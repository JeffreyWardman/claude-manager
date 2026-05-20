import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { usePtyActivity } from "./usePtyActivity";

type Handler = (evt: { payload?: unknown }) => void;

const listeners = new Map<string, Set<Handler>>();
const listenMock = vi.fn();
vi.mock("@tauri-apps/api/event", () => ({
	listen: (...args: unknown[]) => listenMock(...args),
}));

function fireEvent(name: string, payload?: unknown): void {
	const set = listeners.get(name);
	if (!set) {
		return;
	}
	for (const h of set) {
		h({ payload });
	}
}

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

beforeEach(() => {
	listeners.clear();
	listenMock.mockReset();
	listenMock.mockImplementation((name: string, cb: Handler) => {
		if (!listeners.has(name)) {
			listeners.set(name, new Set());
		}
		listeners.get(name)?.add(cb);
		return Promise.resolve(() => {
			listeners.get(name)?.delete(cb);
		});
	});
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("usePtyActivity - registration", () => {
	test("subscribes to all 6 event channels per session", async () => {
		renderHook(() => usePtyActivity(["s1"]));
		await act(async () => {
			await flush();
		});
		const names = [...listenMock.mock.calls.map((c) => c[0])];
		expect(names).toContain("hook-computing-s1");
		expect(names).toContain("hook-agentlaunched-s1");
		expect(names).toContain("hook-agentdone-s1");
		expect(names).toContain("hook-stop-s1");
		expect(names).toContain("pty-data-s1");
		expect(names).toContain("pty-exit-s1");
	});

	test("adding a session subscribes only the new id", async () => {
		const { rerender } = renderHook(({ ids }) => usePtyActivity(ids), {
			initialProps: { ids: ["a"] },
		});
		await act(async () => {
			await flush();
		});
		listenMock.mockClear();
		rerender({ ids: ["a", "b"] });
		await act(async () => {
			await flush();
		});
		const names = [...listenMock.mock.calls.map((c) => c[0])];
		expect(names.every((n) => n.endsWith("-b"))).toBe(true);
	});

	test("removing a session does not crash and clears its activity entry", async () => {
		const { result, rerender } = renderHook(({ ids }) => usePtyActivity(ids), {
			initialProps: { ids: ["a", "b"] },
		});
		await act(async () => {
			await flush();
		});
		await act(async () => {
			fireEvent("hook-computing-a");
			await flush();
		});
		expect(result.current.activityMap.get("a")).toBe("computing");
		rerender({ ids: ["b"] });
		await act(async () => {
			await flush();
		});
		expect(result.current.activityMap.has("a")).toBe(false);
	});
});

describe("usePtyActivity - state machine", () => {
	test("PROMPT moves session to computing", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		await act(async () => {
			fireEvent("hook-computing-s");
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("computing");
	});

	test("STOP without running agents drains to waiting after 1.5s", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		await act(async () => {
			fireEvent("hook-computing-s");
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("computing");
		act(() => fireEvent("hook-stop-s"));
		await act(async () => {
			vi.advanceTimersByTime(1500);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("waiting");
	});

	test("STOP with running agents stays in agentWait (still computing visually)", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		act(() => fireEvent("hook-agentlaunched-s"));
		act(() => fireEvent("hook-stop-s"));
		await act(async () => {
			vi.advanceTimersByTime(2000);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("computing");
	});

	test("AGENT_DONE when last agent finishes drains to waiting", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		act(() => fireEvent("hook-agentlaunched-s"));
		act(() => fireEvent("hook-stop-s"));
		act(() => fireEvent("hook-agentdone-s"));
		await act(async () => {
			vi.advanceTimersByTime(1500);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("waiting");
	});

	test("multiple agents: AGENT_DONE only drains when count hits zero", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		act(() => fireEvent("hook-agentlaunched-s"));
		act(() => fireEvent("hook-agentlaunched-s"));
		act(() => fireEvent("hook-stop-s"));
		act(() => fireEvent("hook-agentdone-s")); // count = 1, still wait
		await act(async () => {
			vi.advanceTimersByTime(2000);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("computing");
		act(() => fireEvent("hook-agentdone-s")); // count = 0, drain
		await act(async () => {
			vi.advanceTimersByTime(1500);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("waiting");
	});

	test("computing → waiting after 60s idle (no PTY/hook)", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		await act(async () => {
			vi.advanceTimersByTime(60_000);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("waiting");
	});

	test("PTY_DATA in computing resets the idle timer", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		await act(async () => {
			vi.advanceTimersByTime(50_000);
		});
		act(() => fireEvent("pty-data-s", "x"));
		await act(async () => {
			vi.advanceTimersByTime(50_000);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("computing");
	});

	test("PROMPT after waiting brings session back to computing", async () => {
		const { result } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		act(() => fireEvent("hook-stop-s"));
		await act(async () => {
			vi.advanceTimersByTime(1500);
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("waiting");
		await act(async () => {
			fireEvent("hook-computing-s");
			await flush();
		});
		expect(result.current.activityMap.get("s")).toBe("computing");
	});

	test("EXIT clears activity and removes session from alivePtys", async () => {
		const onExit = vi.fn();
		const { result } = renderHook(() => usePtyActivity(["s"], undefined, onExit));
		await act(async () => {
			await flush();
		});
		await act(async () => {
			fireEvent("pty-data-s", "hello");
			await flush();
		});
		expect(result.current.alivePtys.has("s")).toBe(true);
		await act(async () => {
			fireEvent("pty-exit-s");
			await flush();
		});
		expect(result.current.alivePtys.has("s")).toBe(false);
		expect(result.current.activityMap.has("s")).toBe(false);
		expect(onExit).toHaveBeenCalledWith("s");
	});
});

describe("usePtyActivity - callbacks", () => {
	test("onInput called when hook-computing fires", async () => {
		const onInput = vi.fn();
		renderHook(() => usePtyActivity(["s"], onInput));
		await act(async () => {
			await flush();
		});
		act(() => fireEvent("hook-computing-s"));
		expect(onInput).toHaveBeenCalledWith("s");
	});

	test("alivePtys tracks pty-data emitters", async () => {
		const { result } = renderHook(() => usePtyActivity(["s1", "s2"]));
		await act(async () => {
			await flush();
		});
		await act(async () => {
			fireEvent("pty-data-s1", "x");
			await flush();
		});
		expect(result.current.alivePtys.has("s1")).toBe(true);
		expect(result.current.alivePtys.has("s2")).toBe(false);
	});
});

describe("usePtyActivity - cleanup", () => {
	test("unmount clears all listeners", async () => {
		const { unmount } = renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		expect(listeners.get("hook-computing-s")?.size).toBe(1);
		unmount();
		expect(listeners.get("hook-computing-s")?.size ?? 0).toBe(0);
	});

	test("late listen() resolution after cleanup unsubscribes immediately", async () => {
		let resolveListen!: (fn: () => void) => void;
		const off = vi.fn();
		listenMock.mockImplementationOnce(
			() =>
				new Promise<() => void>((r) => {
					resolveListen = r;
				}),
		);
		const { unmount } = renderHook(() => usePtyActivity(["s"]));
		unmount();
		resolveListen(off);
		await flush();
		expect(off).toHaveBeenCalled();
	});

	test("listen rejection is swallowed (does not throw)", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		listenMock.mockImplementationOnce(() => Promise.reject(new Error("rpc")));
		renderHook(() => usePtyActivity(["s"]));
		await act(async () => {
			await flush();
		});
		expect(errSpy).toHaveBeenCalled();
		errSpy.mockRestore();
	});
});
