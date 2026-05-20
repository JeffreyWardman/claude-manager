import { act, renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { PendingPty } from "../types";
import { useReloadActiveSessions } from "./useReloadActiveSessions";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

beforeEach(() => {
	invokeMock.mockReset();
	invokeMock.mockResolvedValue(undefined);
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

function renderTestHook(initial: { alivePtys: Set<string>; pendingPty?: PendingPty | null }) {
	const reloadingIdsRef = { current: new Set<string>() };
	const { result, rerender } = renderHook(
		(args: { alivePtys: Set<string>; pendingPty?: PendingPty | null }) => {
			// Stable ref across renders.
			const ref = useRef(reloadingIdsRef.current);
			return useReloadActiveSessions({
				alivePtys: args.alivePtys,
				pendingPty: args.pendingPty ?? null,
				reloadingIdsRef: ref,
			});
		},
		{ initialProps: initial },
	);
	return { result, rerender, reloadingIdsRef };
}

describe("useReloadActiveSessions", () => {
	test("no-op when alivePtys is empty", () => {
		const { result } = renderTestHook({ alivePtys: new Set() });
		act(() => result.current.reloadActiveSessions());
		expect(invokeMock).not.toHaveBeenCalled();
		expect(result.current.aliveSessionCount).toBe(0);
	});

	test("skips the pendingPty tmpId", () => {
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { result } = renderTestHook({
			alivePtys: new Set(["s1", "new-1", "s2"]),
			pendingPty: pending,
		});
		act(() => result.current.reloadActiveSessions());
		expect(invokeMock).toHaveBeenCalledTimes(2);
		const killed = invokeMock.mock.calls.map((c) => (c[1] as { id: string }).id).sort();
		expect(killed).toEqual(["s1", "s2"]);
		expect(result.current.aliveSessionCount).toBe(2);
	});

	test("sets reloadingIdsRef + inFlight before invoking kill", () => {
		const { result, reloadingIdsRef } = renderTestHook({ alivePtys: new Set(["s1", "s2"]) });
		act(() => result.current.reloadActiveSessions());
		expect(reloadingIdsRef.current.has("s1")).toBe(true);
		expect(reloadingIdsRef.current.has("s2")).toBe(true);
	});

	test("bumps reloadVersions for successful kills only", async () => {
		invokeMock.mockImplementation((_cmd: string, args: { id: string }) => {
			return args.id === "good" ? Promise.resolve() : Promise.reject(new Error("kill failed"));
		});
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const { result } = renderTestHook({ alivePtys: new Set(["good", "bad"]) });
		await act(async () => {
			result.current.reloadActiveSessions();
			// Flush microtasks (Promise.allSettled + the .then handler).
			for (let i = 0; i < 5; i++) {
				await Promise.resolve();
			}
		});
		expect(result.current.reloadVersions.good).toBe(1);
		expect(result.current.reloadVersions.bad).toBeUndefined();
		expect(consoleSpy).toHaveBeenCalled();
		consoleSpy.mockRestore();
	});

	test("re-entrant click is skipped while a reload is in flight", async () => {
		// Don't resolve invoke yet so the first reload stays in flight.
		let resolveKill: (() => void) | null = null;
		invokeMock.mockImplementation(
			() =>
				new Promise<void>((r) => {
					resolveKill = () => r();
				}),
		);
		const { result } = renderTestHook({ alivePtys: new Set(["s1"]) });
		act(() => result.current.reloadActiveSessions());
		expect(invokeMock).toHaveBeenCalledTimes(1);
		// Second click while first is still in flight: should be skipped.
		act(() => result.current.reloadActiveSessions());
		expect(invokeMock).toHaveBeenCalledTimes(1);
		// Resolve so the test can clean up without dangling promises.
		await act(async () => {
			resolveKill?.();
			await vi.runOnlyPendingTimersAsync();
		});
	});

	test("safety-net timeout clears reloadingIdsRef after 2s even if pty-exit never arrives", async () => {
		const { result, reloadingIdsRef } = renderTestHook({ alivePtys: new Set(["s1"]) });
		await act(async () => {
			result.current.reloadActiveSessions();
			// Flush microtasks (Promise.allSettled resolution) WITHOUT advancing
			// timers — we want to observe the flag still set before the 2s
			// safety-net fires.
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(reloadingIdsRef.current.has("s1")).toBe(true);
		// Advance past the 2000ms safety timeout.
		await act(async () => {
			await vi.advanceTimersByTimeAsync(2_000);
		});
		expect(reloadingIdsRef.current.has("s1")).toBe(false);
	});
});
