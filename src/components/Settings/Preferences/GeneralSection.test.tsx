import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GeneralSection } from "./GeneralSection";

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

function setup(overrides: Partial<Parameters<typeof GeneralSection>[0]> = {}) {
	const props = {
		skipPermissions: false,
		setSkipPermissions: vi.fn(),
		pendingReload: false,
		setPendingReload: vi.fn(),
		aliveSessionCount: 0,
		onReloadActiveSessions: vi.fn(),
		customShell: "",
		setCustomShell: vi.fn(),
		...overrides,
	};
	render(<GeneralSection {...props} />);
	return props;
}

describe("GeneralSection", () => {
	test("renders headings and shell input", () => {
		setup();
		expect(screen.getByText("SESSION DEFAULTS")).toBeDefined();
		expect(screen.getByText("DEFAULT SHELL")).toBeDefined();
		expect(screen.getByLabelText("Default shell")).toBeDefined();
		expect(screen.getByLabelText(/skip-permissions/)).toBeDefined();
	});

	test("toggling skipPermissions persists and sets pendingReload when sessions alive", () => {
		const props = setup({ aliveSessionCount: 2 });
		const cb = screen.getByLabelText(/skip-permissions/) as HTMLInputElement;
		fireEvent.click(cb);
		expect(props.setSkipPermissions).toHaveBeenCalledWith(true);
		expect(props.setPendingReload).toHaveBeenCalledWith(true);
		expect(memStore.get("skip-permissions")).toBe("true");
	});

	test("toggling skipPermissions does NOT set pendingReload when no sessions alive", () => {
		const props = setup({ aliveSessionCount: 0 });
		fireEvent.click(screen.getByLabelText(/skip-permissions/));
		expect(props.setPendingReload).not.toHaveBeenCalled();
	});

	test("pendingReload prompt is hidden when pendingReload=false", () => {
		setup({ pendingReload: false, aliveSessionCount: 3 });
		expect(screen.queryByRole("button", { name: /Reload/ })).toBeNull();
	});

	test("pendingReload prompt is hidden when no sessions alive", () => {
		setup({ pendingReload: true, aliveSessionCount: 0 });
		expect(screen.queryByRole("button", { name: /Reload/ })).toBeNull();
	});

	test("reload button shows correct pluralization and triggers callbacks", () => {
		const props = setup({ pendingReload: true, aliveSessionCount: 3 });
		const btn = screen.getByRole("button", { name: /Reload 3 active sessions/ });
		fireEvent.click(btn);
		expect(props.onReloadActiveSessions).toHaveBeenCalled();
		expect(props.setPendingReload).toHaveBeenCalledWith(false);
	});

	test("reload button singular form with one session", () => {
		setup({ pendingReload: true, aliveSessionCount: 1 });
		expect(screen.getByRole("button", { name: /Reload 1 active session$/ })).toBeDefined();
	});

	test("customShell input writes to setter and storage", () => {
		const props = setup();
		const input = screen.getByLabelText("Default shell") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "/bin/fish" } });
		expect(props.setCustomShell).toHaveBeenCalledWith("/bin/fish");
		expect(memStore.get("default-shell")).toBe("/bin/fish");
	});
});
