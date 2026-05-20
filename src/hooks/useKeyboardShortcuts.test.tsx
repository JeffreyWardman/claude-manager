import { act, renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { PaneGroup } from "../types";
import { type KeyboardShortcutsOptions, useKeyboardShortcuts } from "./useKeyboardShortcuts";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

const minimizeMock = vi.fn();
vi.mock("@tauri-apps/api/window", () => ({
	getCurrentWindow: () => ({ minimize: minimizeMock }),
}));

const askMock = vi.fn();
vi.mock("@tauri-apps/plugin-dialog", () => ({
	ask: (...args: unknown[]) => askMock(...args),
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

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

function makeGroup(id: string): PaneGroup {
	return { id, name: id, layout: "1x1", slots: [null] };
}

function defaultOptions(): KeyboardShortcutsOptions {
	return {
		selectedId: null,
		groups: [],
		activeGroupId: null,
		activeProfileId: null,
		paletteOpen: false,
		settingsOpen: false,
		configDirRef: { current: "/p" } as React.RefObject<string>,
		refresh: vi.fn(),
		setPaletteOpen: vi.fn(),
		setConversationSearchOpen: vi.fn(),
		setSettingsOpen: vi.fn(),
		setSidebarVisible: vi.fn(),
		setNewSessionOpen: vi.fn(),
		activateGroup: vi.fn(),
		handleDeleteGroup: vi.fn(),
	};
}

function mount(overrides: Partial<KeyboardShortcutsOptions> = {}) {
	const opts = { ...defaultOptions(), ...overrides };
	renderHook(() => {
		const configDirRef = useRef(opts.configDirRef.current);
		useKeyboardShortcuts({ ...opts, configDirRef });
	});
	return opts;
}

function dispatch(key: string, init: Partial<KeyboardEventInit> = {}, target?: HTMLElement) {
	const ev = new KeyboardEvent("keydown", {
		key,
		metaKey: true,
		bubbles: true,
		cancelable: true,
		...init,
	});
	if (target) {
		Object.defineProperty(ev, "target", { value: target });
		target.dispatchEvent(ev);
	} else {
		window.dispatchEvent(ev);
	}
	return ev;
}

beforeEach(() => {
	invokeMock.mockReset();
	invokeMock.mockResolvedValue(undefined);
	minimizeMock.mockReset();
	askMock.mockReset();
	askMock.mockResolvedValue(true);
	memStore.clear();
});
afterEach(() => {
	vi.clearAllMocks();
});

describe("useKeyboardShortcuts", () => {
	test("Cmd+K toggles command palette", () => {
		const setPaletteOpen = vi.fn();
		mount({ setPaletteOpen });
		dispatch("k");
		expect(setPaletteOpen).toHaveBeenCalledTimes(1);
		const updater = setPaletteOpen.mock.calls[0][0];
		expect(updater(false)).toBe(true);
		expect(updater(true)).toBe(false);
	});

	test("Cmd+Shift+F opens conversation search", () => {
		const setConversationSearchOpen = vi.fn();
		mount({ setConversationSearchOpen });
		dispatch("F", { shiftKey: true });
		expect(setConversationSearchOpen).toHaveBeenCalledWith(true);
	});

	test("Cmd+P toggles settings", () => {
		const setSettingsOpen = vi.fn();
		mount({ setSettingsOpen });
		dispatch("p");
		expect(setSettingsOpen).toHaveBeenCalledTimes(1);
	});

	test("Cmd+B toggles sidebar and persists to localStorage", () => {
		const setSidebarVisible = vi.fn();
		mount({ setSidebarVisible });
		dispatch("b");
		const updater = setSidebarVisible.mock.calls[0][0];
		expect(updater(true)).toBe(false);
		expect(memStore.get("sidebar-visible")).toBe("false");
		expect(updater(false)).toBe(true);
		expect(memStore.get("sidebar-visible")).toBe("true");
	});

	test("Cmd+T opens new session dialog", () => {
		const setNewSessionOpen = vi.fn();
		mount({ setNewSessionOpen });
		dispatch("t");
		expect(setNewSessionOpen).toHaveBeenCalledWith(true);
	});

	test("Cmd+T inside <input> is ignored", () => {
		const setNewSessionOpen = vi.fn();
		mount({ setNewSessionOpen });
		const input = document.createElement("input");
		document.body.appendChild(input);
		dispatch("t", {}, input);
		expect(setNewSessionOpen).not.toHaveBeenCalled();
		input.remove();
	});

	test("Cmd+Shift+N also opens new session", () => {
		const setNewSessionOpen = vi.fn();
		mount({ setNewSessionOpen });
		dispatch("N", { shiftKey: true });
		expect(setNewSessionOpen).toHaveBeenCalledWith(true);
	});

	test("Cmd+M minimizes window", async () => {
		mount();
		await act(async () => {
			dispatch("m");
			await flush(10);
		});
		expect(minimizeMock).toHaveBeenCalled();
	});

	test("Cmd+N opens new window with active profile", () => {
		mount({ activeProfileId: "prof-1" });
		dispatch("n");
		expect(invokeMock).toHaveBeenCalledWith("new_window", { profile: "prof-1" });
	});

	test("Cmd+W deletes selected session after confirm", async () => {
		const refresh = vi.fn();
		askMock.mockResolvedValue(true);
		mount({ selectedId: "sess-1", refresh });
		await act(async () => {
			dispatch("w");
			await flush(10);
		});
		expect(askMock).toHaveBeenCalled();
		await act(async () => {
			await flush(10);
		});
		expect(invokeMock).toHaveBeenCalledWith("delete_session", {
			configDir: "/p",
			sessionId: "sess-1",
		});
	});

	test("Cmd+W inside <textarea> falls through (no delete)", () => {
		mount({ selectedId: "sess-1" });
		const ta = document.createElement("textarea");
		document.body.appendChild(ta);
		dispatch("w", {}, ta);
		expect(askMock).not.toHaveBeenCalled();
		ta.remove();
	});

	test("Cmd+W with no selection is a no-op outside inputs", async () => {
		mount({ selectedId: null });
		dispatch("w");
		await flush();
		expect(askMock).not.toHaveBeenCalled();
	});

	test("Cmd+Backspace deletes the active group when one is active", () => {
		const handleDeleteGroup = vi.fn();
		mount({ activeGroupId: "g1", handleDeleteGroup });
		dispatch("Backspace");
		expect(handleDeleteGroup).toHaveBeenCalledWith("g1");
	});

	test("Cmd+1..9 jumps to group N", () => {
		const activateGroup = vi.fn();
		const groups = [makeGroup("g1"), makeGroup("g2"), makeGroup("g3")];
		mount({ groups, activateGroup });
		dispatch("2");
		expect(activateGroup).toHaveBeenCalledWith("g2");
	});

	test("Cmd+digit out of range is a no-op", () => {
		const activateGroup = vi.fn();
		mount({ groups: [makeGroup("g1")], activateGroup });
		dispatch("5");
		expect(activateGroup).not.toHaveBeenCalled();
	});

	test("Cmd+digit inside <input> is ignored", () => {
		const activateGroup = vi.fn();
		mount({ groups: [makeGroup("g1"), makeGroup("g2")], activateGroup });
		const input = document.createElement("input");
		document.body.appendChild(input);
		dispatch("2", {}, input);
		expect(activateGroup).not.toHaveBeenCalled();
		input.remove();
	});

	test("Cmd+digit while palette open is ignored", () => {
		const activateGroup = vi.fn();
		mount({ paletteOpen: true, groups: [makeGroup("g1"), makeGroup("g2")], activateGroup });
		dispatch("2");
		expect(activateGroup).not.toHaveBeenCalled();
	});

	test("Cmd+digit while settings open is ignored", () => {
		const activateGroup = vi.fn();
		mount({ settingsOpen: true, groups: [makeGroup("g1"), makeGroup("g2")], activateGroup });
		dispatch("2");
		expect(activateGroup).not.toHaveBeenCalled();
	});

	test("Ctrl+Tab cycles groups forward", () => {
		const activateGroup = vi.fn();
		mount({
			groups: [makeGroup("g1"), makeGroup("g2"), makeGroup("g3")],
			activeGroupId: "g1",
			activateGroup,
		});
		const ev = new KeyboardEvent("keydown", {
			key: "Tab",
			ctrlKey: true,
			bubbles: true,
			cancelable: true,
		});
		window.dispatchEvent(ev);
		expect(activateGroup).toHaveBeenCalledWith("g2");
	});

	test("Ctrl+Shift+Tab cycles groups backward", () => {
		const activateGroup = vi.fn();
		mount({
			groups: [makeGroup("g1"), makeGroup("g2"), makeGroup("g3")],
			activeGroupId: "g1",
			activateGroup,
		});
		const ev = new KeyboardEvent("keydown", {
			key: "Tab",
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
		window.dispatchEvent(ev);
		expect(activateGroup).toHaveBeenCalledWith("g3");
	});

	test("non-modifier key inside input does not trigger group jump", () => {
		const activateGroup = vi.fn();
		mount({ groups: [makeGroup("g1")], activateGroup });
		// No modifier — fall through entirely.
		const ev = new KeyboardEvent("keydown", { key: "1", bubbles: true, cancelable: true });
		window.dispatchEvent(ev);
		expect(activateGroup).not.toHaveBeenCalled();
	});

	test("declines delete when user cancels confirm dialog", async () => {
		askMock.mockResolvedValue(false);
		const refresh = vi.fn();
		mount({ selectedId: "sess-1", refresh });
		dispatch("w");
		await act(async () => {
			await flush(10);
		});
		expect(invokeMock).not.toHaveBeenCalledWith("delete_session", expect.anything());
	});
});
