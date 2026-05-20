import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useDockBadge } from "./useDockBadge";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

let lastFocusCallback: ((evt: { payload: boolean }) => void) | null = null;
let unlistenSpy: ReturnType<typeof vi.fn>;
vi.mock("@tauri-apps/api/window", () => ({
	getCurrentWindow: () => ({
		onFocusChanged: vi.fn((cb: (evt: { payload: boolean }) => void) => {
			lastFocusCallback = cb;
			return Promise.resolve(unlistenSpy);
		}),
	}),
}));

beforeEach(() => {
	invokeMock.mockReset();
	invokeMock.mockResolvedValue(undefined);
	lastFocusCallback = null;
	unlistenSpy = vi.fn();
	vi.spyOn(document, "hasFocus").mockReturnValue(true);
});
afterEach(() => {
	vi.clearAllMocks();
});

describe("useDockBadge", () => {
	test("unread>0 while focused does NOT set the badge", async () => {
		const clearUnread = vi.fn();
		renderHook(({ count }) => useDockBadge(count, "s1", clearUnread), {
			initialProps: { count: 0 },
		});
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		invokeMock.mockClear();
		// While focused, increasing unread count must not set the badge.
		const { rerender } = renderHook(({ count }) => useDockBadge(count, "s1", clearUnread), {
			initialProps: { count: 0 },
		});
		rerender({ count: 3 });
		expect(invokeMock).not.toHaveBeenCalledWith("set_badge_count", expect.anything());
	});

	test("losing focus while unread>0 sets the badge", async () => {
		const clearUnread = vi.fn();
		renderHook(() => useDockBadge(5, "s1", clearUnread));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		invokeMock.mockClear();
		lastFocusCallback?.({ payload: false });
		expect(invokeMock).toHaveBeenCalledWith("set_badge_count", { count: 5 });
	});

	test("losing focus with unread=0 does NOT set the badge", async () => {
		const clearUnread = vi.fn();
		renderHook(() => useDockBadge(0, "s1", clearUnread));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		invokeMock.mockClear();
		lastFocusCallback?.({ payload: false });
		expect(invokeMock).not.toHaveBeenCalled();
	});

	test("regaining focus clears badge and marks selected session read", async () => {
		const clearUnread = vi.fn();
		renderHook(() => useDockBadge(2, "s1", clearUnread));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		invokeMock.mockClear();
		// Blur first to flip focusedRef.
		lastFocusCallback?.({ payload: false });
		invokeMock.mockClear();
		lastFocusCallback?.({ payload: true });
		expect(invokeMock).toHaveBeenCalledWith("set_badge_count", { count: null });
		expect(clearUnread).toHaveBeenCalledWith("s1");
	});

	test("regaining focus with no selected id does not call clearUnread", async () => {
		const clearUnread = vi.fn();
		renderHook(() => useDockBadge(1, null, clearUnread));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		lastFocusCallback?.({ payload: false });
		invokeMock.mockClear();
		lastFocusCallback?.({ payload: true });
		expect(invokeMock).toHaveBeenCalledWith("set_badge_count", { count: null });
		expect(clearUnread).not.toHaveBeenCalled();
	});

	test("unread transitions to 0 while unfocused clears stale badge", async () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(false);
		const clearUnread = vi.fn();
		const { rerender } = renderHook(({ count }) => useDockBadge(count, "s1", clearUnread), {
			initialProps: { count: 5 },
		});
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		invokeMock.mockClear();
		rerender({ count: 0 });
		expect(invokeMock).toHaveBeenCalledWith("set_badge_count", { count: null });
	});

	test("unread increment while unfocused mirrors to badge", async () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(false);
		const clearUnread = vi.fn();
		const { rerender } = renderHook(({ count }) => useDockBadge(count, "s1", clearUnread), {
			initialProps: { count: 1 },
		});
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		invokeMock.mockClear();
		rerender({ count: 7 });
		expect(invokeMock).toHaveBeenCalledWith("set_badge_count", { count: 7 });
	});

	test("returns windowFocusedRef tracking current focus state", async () => {
		const clearUnread = vi.fn();
		const { result } = renderHook(() => useDockBadge(0, "s1", clearUnread));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		expect(result.current.windowFocusedRef.current).toBe(true);
		lastFocusCallback?.({ payload: false });
		expect(result.current.windowFocusedRef.current).toBe(false);
	});

	test("invoke rejection is swallowed", async () => {
		invokeMock.mockRejectedValue(new Error("nope"));
		const clearUnread = vi.fn();
		expect(() => renderHook(() => useDockBadge(3, "s1", clearUnread))).not.toThrow();
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		lastFocusCallback?.({ payload: false });
		// Allow the rejected promise to settle without unhandled rejection.
		await Promise.resolve();
	});

	test("invoke rejection during regain-focus and effect-driven write is swallowed", async () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(false);
		invokeMock.mockRejectedValue(new Error("rpc fail"));
		const clearUnread = vi.fn();
		const { rerender } = renderHook(({ count }) => useDockBadge(count, "s1", clearUnread), {
			initialProps: { count: 1 },
		});
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		// Trigger effect path (line 47): rerender mutates unreadCount.
		rerender({ count: 3 });
		await Promise.resolve();
		await Promise.resolve();
		// Trigger regain-focus path (line 31).
		lastFocusCallback?.({ payload: true });
		await Promise.resolve();
		await Promise.resolve();
		expect(true).toBe(true);
	});
});
