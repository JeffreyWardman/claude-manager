import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Profile } from "../../types";

const memStore = new Map<string, string>();
const memLocalStorage = {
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
};
Object.defineProperty(globalThis, "localStorage", {
	value: memLocalStorage,
	configurable: true,
});

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn(() => Promise.resolve("macos")),
}));

vi.mock("./Preferences/LayoutsSection", () => ({
	LayoutsSection: () => <div data-testid="layouts-section">layouts</div>,
}));
vi.mock("./Preferences/GeneralSection", () => ({
	GeneralSection: () => <div data-testid="general-section">general</div>,
}));
vi.mock("./Preferences/SoundSection", () => ({
	SoundSection: () => <div data-testid="sound-section">sound</div>,
}));
vi.mock("./Preferences/IgnoreSection", () => ({
	IgnoreSection: () => <div data-testid="ignore-section">ignore</div>,
}));
vi.mock("./Preferences/ProfilesSection", () => ({
	ProfilesSection: () => <div data-testid="profiles-section">profiles</div>,
}));

import { PreferencesTab } from "./PreferencesTab";

const baseProps = {
	enabledLayouts: [],
	onChangeEnabledLayouts: vi.fn(),
	hideStaleEnabled: false,
	hideStaleMin: 1,
	onChangeHideStale: vi.fn(),
	hideOldEnabled: false,
	hideOldDays: 30,
	onChangeHideOld: vi.fn(),
	maxSessions: 50,
	onChangeMaxSessions: vi.fn(),
	aliveSessionCount: 0,
	onReloadActiveSessions: vi.fn(),
	profiles: [] as Profile[],
	onSaveProfiles: vi.fn(),
	onRefreshProfiles: vi.fn(),
};

beforeEach(() => {
	memStore.clear();
});
afterEach(() => {
	memStore.clear();
});

describe("PreferencesTab", () => {
	test("renders nav and defaults to General section", () => {
		render(<PreferencesTab {...baseProps} />);
		expect(screen.getByRole("button", { name: "General" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Layouts" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Sound" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Filters" })).toBeDefined();
		expect(screen.getByTestId("general-section")).toBeDefined();
	});

	test("hides Profiles entry when fewer than 2 profiles", () => {
		render(<PreferencesTab {...baseProps} />);
		expect(screen.queryByRole("button", { name: "Profiles" })).toBeNull();
	});

	test("shows Profiles entry with 2+ profiles", () => {
		const profiles: Profile[] = [
			{ id: "p1", name: "P1", path: "/p1", hidden: false },
			{ id: "p2", name: "P2", path: "/p2", hidden: false },
		];
		render(<PreferencesTab {...baseProps} profiles={profiles} />);
		expect(screen.getByRole("button", { name: "Profiles" })).toBeDefined();
	});

	test("clicking Layouts shows the LayoutsSection", () => {
		render(<PreferencesTab {...baseProps} />);
		fireEvent.click(screen.getByRole("button", { name: "Layouts" }));
		expect(screen.getByTestId("layouts-section")).toBeDefined();
		expect(screen.queryByTestId("general-section")).toBeNull();
	});

	test("clicking Sound shows the SoundSection", () => {
		render(<PreferencesTab {...baseProps} />);
		fireEvent.click(screen.getByRole("button", { name: "Sound" }));
		expect(screen.getByTestId("sound-section")).toBeDefined();
	});

	test("clicking Filters shows the IgnoreSection", () => {
		render(<PreferencesTab {...baseProps} />);
		fireEvent.click(screen.getByRole("button", { name: "Filters" }));
		expect(screen.getByTestId("ignore-section")).toBeDefined();
	});

	test("clicking Profiles shows the ProfilesSection", () => {
		const profiles: Profile[] = [
			{ id: "p1", name: "P1", path: "/p1", hidden: false },
			{ id: "p2", name: "P2", path: "/p2", hidden: false },
		];
		render(<PreferencesTab {...baseProps} profiles={profiles} />);
		fireEvent.click(screen.getByRole("button", { name: "Profiles" }));
		expect(screen.getByTestId("profiles-section")).toBeDefined();
	});

	test("on Windows platform, populates default notif sound path when empty", async () => {
		const core = await import("@tauri-apps/api/core");
		(core.invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce("windows");
		render(<PreferencesTab {...baseProps} />);
		await new Promise((r) => setTimeout(r, 0));
		expect(localStorage.getItem("notif-sound-path")).toBe("C:\\Windows\\Media\\Windows Ding.wav");
	});

	test("on Windows platform, leaves notif sound path alone when already set", async () => {
		localStorage.setItem("notif-sound-path", "/custom.wav");
		const core = await import("@tauri-apps/api/core");
		(core.invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce("windows");
		render(<PreferencesTab {...baseProps} />);
		await new Promise((r) => setTimeout(r, 0));
		expect(localStorage.getItem("notif-sound-path")).toBe("/custom.wav");
	});

	test("survives get_platform rejection", async () => {
		const core = await import("@tauri-apps/api/core");
		(core.invoke as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("nope"));
		render(<PreferencesTab {...baseProps} />);
		await new Promise((r) => setTimeout(r, 0));
		expect(screen.getByTestId("general-section")).toBeDefined();
	});
});
