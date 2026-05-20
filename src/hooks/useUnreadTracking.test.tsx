import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ActivityState } from "./usePtyActivity";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (cmd: string, args?: unknown) => invokeMock(cmd, args),
}));

import { useUnreadTracking } from "./useUnreadTracking";

// In-memory localStorage stub (jsdom in this vitest version doesn't ship one).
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

function setupHook(initial: {
	map: Map<string, ActivityState>;
	selectedId: string | null;
	focused: boolean;
}) {
	const setUnread = vi.fn();
	const focusedRef = { current: initial.focused };
	const { rerender } = renderHook(
		({ map, selectedId }: { map: Map<string, ActivityState>; selectedId: string | null }) =>
			useUnreadTracking(map, selectedId, focusedRef as React.RefObject<boolean>, setUnread),
		{ initialProps: { map: initial.map, selectedId: initial.selectedId } },
	);
	return { setUnread, focusedRef, rerender };
}

describe("useUnreadTracking", () => {
	beforeEach(() => {
		memStore.clear();
		invokeMock.mockReset();
		invokeMock.mockResolvedValue(undefined);
	});
	afterEach(() => {
		memStore.clear();
		vi.clearAllMocks();
	});

	test("marks unread on computing→waiting when id is not selected", () => {
		const { setUnread, rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		setUnread.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(setUnread).toHaveBeenCalledTimes(1);
		// Verify the updater produces a set containing "a".
		const updater = setUnread.mock.calls[0][0] as (s: Set<string>) => Set<string>;
		const result = updater(new Set());
		expect(result.has("a")).toBe(true);
	});

	test("marks unread when id IS selected but window is unfocused", () => {
		const { setUnread, rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "a",
			focused: false,
		});
		setUnread.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "a",
		});
		expect(setUnread).toHaveBeenCalledTimes(1);
	});

	test("does NOT mark unread when selected AND focused", () => {
		const { setUnread, rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "a",
			focused: true,
		});
		setUnread.mockClear();
		invokeMock.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "a",
		});
		expect(setUnread).not.toHaveBeenCalled();
		expect(invokeMock).not.toHaveBeenCalled();
	});

	test("setUnread updater is idempotent — returns same set when id already present", () => {
		const { setUnread, rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		setUnread.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		const updater = setUnread.mock.calls[0][0] as (s: Set<string>) => Set<string>;
		const existing = new Set(["a"]);
		expect(updater(existing)).toBe(existing);
	});

	test("plays notification sound exactly once per transition (soundFiredRef)", () => {
		memStore.set("notif-sound-enabled", "true");
		memStore.set("notif-sound-path", "/path/to/sound.wav");
		const { rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		invokeMock.mockClear();
		// First waiting render — should play sound.
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(invokeMock).toHaveBeenCalledTimes(1);
		expect(invokeMock).toHaveBeenCalledWith("play_sound", { path: "/path/to/sound.wav" });
		// Re-render with same waiting state — soundFiredRef must block a second play.
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(invokeMock).toHaveBeenCalledTimes(1);
	});

	test("does not play sound when notif-sound-enabled is false", () => {
		memStore.set("notif-sound-enabled", "false");
		memStore.set("notif-sound-path", "/path/x.wav");
		const { rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		invokeMock.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(invokeMock).not.toHaveBeenCalled();
	});

	test("does not play sound when notif-sound-path is empty", () => {
		memStore.set("notif-sound-enabled", "true");
		// no notif-sound-path set => readString returns "" => no invoke.
		const { rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		invokeMock.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(invokeMock).not.toHaveBeenCalled();
	});

	test("soundFiredRef cleared when session leaves waiting — next cycle re-fires", () => {
		memStore.set("notif-sound-enabled", "true");
		memStore.set("notif-sound-path", "/sound.wav");
		const { rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		invokeMock.mockClear();
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(invokeMock).toHaveBeenCalledTimes(1);
		// Back to computing — clears the flag.
		rerender({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
		});
		// New transition back to waiting — should fire again.
		rerender({
			map: new Map<string, ActivityState>([["a", "waiting"]]),
			selectedId: "b",
		});
		expect(invokeMock).toHaveBeenCalledTimes(2);
	});

	test("does not fire when prev state was not computing (e.g. idle→waiting)", () => {
		const setUnread = vi.fn();
		const focusedRef = { current: true };
		// Initial map empty, then directly to waiting — prev.get is undefined, not "computing".
		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				useUnreadTracking(map, "b", focusedRef as React.RefObject<boolean>, setUnread),
			{ initialProps: { map: new Map<string, ActivityState>() } },
		);
		rerender({ map: new Map<string, ActivityState>([["a", "waiting"]]) });
		expect(setUnread).not.toHaveBeenCalled();
	});

	test("invoke rejection is swallowed (catch handler)", async () => {
		memStore.set("notif-sound-enabled", "true");
		memStore.set("notif-sound-path", "/sound.wav");
		invokeMock.mockReset();
		invokeMock.mockRejectedValue(new Error("nope"));
		const { rerender } = setupHook({
			map: new Map<string, ActivityState>([["a", "computing"]]),
			selectedId: "b",
			focused: true,
		});
		// Must not throw despite the rejection.
		expect(() =>
			rerender({
				map: new Map<string, ActivityState>([["a", "waiting"]]),
				selectedId: "b",
			}),
		).not.toThrow();
		// Drain microtasks so the unhandled rejection is captured by the .catch handler.
		await Promise.resolve();
		await Promise.resolve();
	});
});
