import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClaudeSession } from "../types";
import { useSessions } from "./useSessions";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

let lastListenHandler: ((evt: { payload: unknown }) => void) | null = null;
let listenUnlisten: ReturnType<typeof vi.fn>;
const listenMock = vi.fn();
vi.mock("@tauri-apps/api/event", () => ({
	listen: (...args: unknown[]) => listenMock(...args),
}));

function makeSession(id: string): ClaudeSession {
	return {
		pid: 1,
		session_id: id,
		cwd: "/x",
		project_name: "p",
		started_at: 0,
		last_modified: 0,
		status: "active",
		display_name: null,
		git_branch: null,
		pending_rename: null,
		message_count: 0,
	};
}

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

beforeEach(() => {
	invokeMock.mockReset();
	listenMock.mockReset();
	listenUnlisten = vi.fn();
	lastListenHandler = null;
	listenMock.mockImplementation((_event: string, cb: (evt: { payload: unknown }) => void) => {
		lastListenHandler = cb;
		return Promise.resolve(listenUnlisten);
	});
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("useSessions", () => {
	test("performs initial refresh and updates state", async () => {
		invokeMock.mockResolvedValue([makeSession("a")]);
		const { result } = renderHook(() => useSessions("/p", 50));
		expect(result.current.loading).toBe(true);
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledWith("get_sessions", {
			configDir: "/p",
			maxSessions: 50,
			keepIds: [],
		});
		expect(result.current.sessions).toEqual([makeSession("a")]);
		expect(result.current.loading).toBe(false);
	});

	test("sends grouped session ids for the requested profile as keepIds", async () => {
		// Grouped sessions must be exempt from the backend cap, or the group
		// prune in App.tsx drops them once newer sessions push them out.
		localStorage.setItem(
			"pane-groups:/p",
			JSON.stringify([{ id: "g", name: "G", layout: "2x1", slots: ["s1", null] }]),
		);
		localStorage.setItem(
			"pane-groups:/other",
			JSON.stringify([{ id: "h", name: "H", layout: "1x1", slots: ["s9"] }]),
		);
		invokeMock.mockResolvedValue([]);
		renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledWith("get_sessions", {
			configDir: "/p",
			maxSessions: 50,
			keepIds: ["s1"],
		});
		localStorage.clear();
	});

	test("polls every 3 seconds", async () => {
		invokeMock.mockResolvedValue([]);
		renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(3000);
		expect(invokeMock).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(3000);
		expect(invokeMock).toHaveBeenCalledTimes(3);
	});

	test("sessions-changed event triggers refresh", async () => {
		invokeMock.mockResolvedValue([]);
		renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledTimes(1);
		lastListenHandler?.({ payload: null });
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledTimes(2);
	});

	test("drops stale invoke result when configDir changes mid-flight", async () => {
		let resolveFirst!: (v: ClaudeSession[]) => void;
		invokeMock.mockImplementationOnce(
			() =>
				new Promise<ClaudeSession[]>((r) => {
					resolveFirst = r;
				}),
		);
		invokeMock.mockResolvedValue([makeSession("from-second")]);
		const { result, rerender } = renderHook(({ dir }) => useSessions(dir, 50), {
			initialProps: { dir: "/a" },
		});
		await act(async () => {
			await flush();
		});
		// Switch profile while the first invoke is still pending.
		rerender({ dir: "/b" });
		await act(async () => {
			await flush();
		});
		// Resolve the now-stale first invoke; it must NOT clobber state.
		resolveFirst([makeSession("stale")]);
		await act(async () => {
			await flush();
		});
		expect(result.current.sessions).toEqual([makeSession("from-second")]);
	});

	test("flips loading=true when configDir changes", async () => {
		let resolveFirst!: (v: ClaudeSession[]) => void;
		invokeMock.mockImplementationOnce(
			() =>
				new Promise<ClaudeSession[]>((r) => {
					resolveFirst = r;
				}),
		);
		let resolveSecond!: (v: ClaudeSession[]) => void;
		invokeMock.mockImplementationOnce(
			() =>
				new Promise<ClaudeSession[]>((r) => {
					resolveSecond = r;
				}),
		);
		const { result, rerender } = renderHook(({ dir }) => useSessions(dir, 50), {
			initialProps: { dir: "/a" },
		});
		await act(async () => {
			await flush();
		});
		resolveFirst([makeSession("a")]);
		await act(async () => {
			await flush();
		});
		expect(result.current.loading).toBe(false);
		rerender({ dir: "/b" });
		// After profile switch, loading is true again until new data arrives.
		expect(result.current.loading).toBe(true);
		resolveSecond([makeSession("b")]);
		await act(async () => {
			await flush();
		});
		expect(result.current.loading).toBe(false);
	});

	test("cleanup clears interval and unlistens", async () => {
		invokeMock.mockResolvedValue([]);
		const { unmount } = renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		unmount();
		expect(listenUnlisten).toHaveBeenCalled();
	});

	test("logs error when invoke rejects but does not throw", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		invokeMock.mockRejectedValue(new Error("boom"));
		const { result } = renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		expect(consoleSpy).toHaveBeenCalled();
		expect(result.current.loading).toBe(false);
		consoleSpy.mockRestore();
	});

	test("listen resolved after unmount calls the returned unlisten immediately", async () => {
		invokeMock.mockResolvedValue([]);
		let resolveListen!: (fn: () => void) => void;
		listenMock.mockImplementationOnce(
			() =>
				new Promise<() => void>((r) => {
					resolveListen = r;
				}),
		);
		const { unmount } = renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		unmount();
		resolveListen(listenUnlisten as unknown as () => void);
		await act(async () => {
			await flush();
		});
		expect(listenUnlisten).toHaveBeenCalled();
	});

	test("manual refresh() call triggers another invoke", async () => {
		invokeMock.mockResolvedValue([]);
		const { result } = renderHook(() => useSessions("/p", 50));
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledTimes(1);
		await result.current.refresh();
		expect(invokeMock).toHaveBeenCalledTimes(2);
	});
});
