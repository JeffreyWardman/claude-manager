import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { IgnoreSection } from "./IgnoreSection";

const memStore = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
	value: {
		getItem: (k: string) => memStore.get(k) ?? null,
		setItem: (k: string, v: string) => {
			memStore.set(k, String(v));
		},
		removeItem: (k: string) => {
			memStore.delete(k);
		},
		clear: () => memStore.clear(),
		get length() {
			return memStore.size;
		},
		key: (i: number) => Array.from(memStore.keys())[i] ?? null,
	},
	configurable: true,
});

beforeEach(() => memStore.clear());
afterEach(() => memStore.clear());

function setup(overrides: Partial<Parameters<typeof IgnoreSection>[0]> = {}) {
	const props = {
		hideStaleEnabled: false,
		hideStaleMin: 2,
		onChangeHideStale: vi.fn(),
		hideOldEnabled: false,
		hideOldDays: 30,
		onChangeHideOld: vi.fn(),
		maxSessions: 50,
		onChangeMaxSessions: vi.fn(),
		ignorePatterns: "",
		setIgnorePatterns: vi.fn(),
		...overrides,
	};
	render(<IgnoreSection {...props} />);
	return props;
}

describe("IgnoreSection", () => {
	test("renders filter rows and ignore-patterns textarea", () => {
		setup();
		expect(screen.getByText("FILTERS")).toBeDefined();
		expect(screen.getByLabelText("Hide stale enabled")).toBeDefined();
		expect(screen.getByLabelText("Hide old enabled")).toBeDefined();
		expect(screen.getByLabelText("Max sessions")).toBeDefined();
		expect(screen.getByLabelText("Ignore patterns")).toBeDefined();
	});

	test("hide-stale toggle calls onChangeHideStale with min", () => {
		const props = setup({ hideStaleEnabled: false, hideStaleMin: 5 });
		fireEvent.click(screen.getByLabelText("Hide stale enabled"));
		expect(props.onChangeHideStale).toHaveBeenCalledWith(true, 5);
	});

	test("hide-stale draft commits on blur with valid number", () => {
		const props = setup({ hideStaleEnabled: true, hideStaleMin: 2 });
		const input = screen.getByLabelText("Min messages") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "7" } });
		fireEvent.blur(input);
		expect(props.onChangeHideStale).toHaveBeenCalledWith(true, 7);
	});

	test("hide-stale draft reverts on blur with invalid number", () => {
		const props = setup({ hideStaleEnabled: true, hideStaleMin: 2 });
		const input = screen.getByLabelText("Min messages") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "" } });
		fireEvent.blur(input);
		expect(props.onChangeHideStale).not.toHaveBeenCalled();
	});

	test("hide-old toggle calls onChangeHideOld with days", () => {
		const props = setup({ hideOldDays: 14 });
		fireEvent.click(screen.getByLabelText("Hide old enabled"));
		expect(props.onChangeHideOld).toHaveBeenCalledWith(true, 14);
	});

	test("hide-old draft commits on blur", () => {
		const props = setup({ hideOldEnabled: true, hideOldDays: 30 });
		const input = screen.getByLabelText("Days") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "60" } });
		fireEvent.blur(input);
		expect(props.onChangeHideOld).toHaveBeenCalledWith(true, 60);
	});

	test("max-sessions commit fires callback", () => {
		const props = setup({ maxSessions: 50 });
		const input = screen.getByLabelText("Max sessions") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "100" } });
		fireEvent.blur(input);
		expect(props.onChangeMaxSessions).toHaveBeenCalledWith(100);
	});

	test("ignore-patterns textarea writes through to setter and storage", () => {
		const props = setup();
		const ta = screen.getByLabelText("Ignore patterns") as HTMLTextAreaElement;
		fireEvent.change(ta, { target: { value: "node_modules\n*.log" } });
		expect(props.setIgnorePatterns).toHaveBeenCalledWith("node_modules\n*.log");
		expect(memStore.get("ignore-patterns")).toBe("node_modules\n*.log");
	});

	test("number field strips non-numeric chars", () => {
		const props = setup({ hideStaleEnabled: true, hideStaleMin: 2 });
		const input = screen.getByLabelText("Min messages") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "abc42" } });
		fireEvent.blur(input);
		expect(props.onChangeHideStale).toHaveBeenCalledWith(true, 42);
	});
});
