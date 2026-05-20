import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SoundSection } from "./SoundSection";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
	convertFileSrc: (s: string) => `tauri://${s}`,
}));

const openMock = vi.fn();
vi.mock("@tauri-apps/plugin-dialog", () => ({
	open: (...args: unknown[]) => openMock(...args),
}));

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

beforeEach(() => {
	memStore.clear();
	invokeMock.mockReset().mockResolvedValue(undefined);
	openMock.mockReset();
	// Stub Audio so the custom-file path doesn't try to play.
	(globalThis as unknown as { Audio: typeof Audio }).Audio = class {
		play() {
			return Promise.resolve();
		}
	} as unknown as typeof Audio;
});
afterEach(() => memStore.clear());

function setup(overrides: Partial<Parameters<typeof SoundSection>[0]> = {}) {
	const props = {
		platform: "macos",
		notifSound: true,
		setNotifSound: vi.fn(),
		notifSoundPath: "/System/Library/Sounds/Glass.aiff",
		setNotifSoundPath: vi.fn(),
		...overrides,
	};
	render(<SoundSection {...props} />);
	return props;
}

describe("SoundSection", () => {
	test("renders heading and toggle", () => {
		setup({ notifSound: false });
		expect(screen.getByText("COMPLETION SOUND")).toBeDefined();
		expect(screen.getByLabelText(/Play sound/)).toBeDefined();
	});

	test("toggle off hides sound presets", () => {
		setup({ notifSound: false });
		expect(screen.queryByRole("button", { name: "Glass" })).toBeNull();
	});

	test("toggle on shows presets for platform", () => {
		setup({ platform: "macos", notifSound: true });
		expect(screen.getByRole("button", { name: "Glass" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Basso" })).toBeDefined();
	});

	test("clicking notifSound checkbox writes to setter and storage", () => {
		const props = setup({ notifSound: false });
		const cb = screen.getByLabelText(/Play sound/) as HTMLInputElement;
		fireEvent.click(cb);
		expect(props.setNotifSound).toHaveBeenCalledWith(true);
		expect(memStore.get("notif-sound-enabled")).toBe("true");
	});

	test("clicking a sound preset fires invoke('play_sound')", () => {
		const props = setup();
		fireEvent.click(screen.getByRole("button", { name: "Basso" }));
		expect(props.setNotifSoundPath).toHaveBeenCalledWith("/System/Library/Sounds/Basso.aiff");
		expect(memStore.get("notif-sound-path")).toBe("/System/Library/Sounds/Basso.aiff");
		expect(invokeMock).toHaveBeenCalledWith("play_sound", {
			path: "/System/Library/Sounds/Basso.aiff",
		});
	});

	test("custom file button opens dialog and sets path on string return", async () => {
		const props = setup({ notifSoundPath: "" });
		openMock.mockResolvedValue("/Users/me/sound.mp3");
		fireEvent.click(screen.getByRole("button", { name: "Custom file..." }));
		// Let microtasks settle for the dynamic import + await chain.
		await new Promise((r) => setTimeout(r, 0));
		await new Promise((r) => setTimeout(r, 0));
		expect(openMock).toHaveBeenCalled();
		expect(props.setNotifSoundPath).toHaveBeenCalledWith("/Users/me/sound.mp3");
	});

	test("custom file dialog cancel (null) does not update path", async () => {
		const props = setup({ notifSoundPath: "" });
		openMock.mockResolvedValue(null);
		fireEvent.click(screen.getByRole("button", { name: "Custom file..." }));
		await new Promise((r) => setTimeout(r, 0));
		expect(props.setNotifSoundPath).not.toHaveBeenCalled();
	});

	test("custom path shows basename label", () => {
		setup({ notifSoundPath: "/Users/me/Music/cool.mp3" });
		expect(screen.getByText("cool.mp3")).toBeDefined();
	});

	test("system path does not show custom basename label", () => {
		setup({ notifSoundPath: "/System/Library/Sounds/Glass.aiff" });
		expect(screen.queryByText("Glass.aiff")).toBeNull();
	});

	test("unknown platform falls back to macOS sounds", () => {
		setup({ platform: "weird-os" });
		expect(screen.getByRole("button", { name: "Glass" })).toBeDefined();
	});
});
