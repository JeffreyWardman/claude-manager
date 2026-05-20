import { act, renderHook } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClaudeSession } from "../types";
import { useNewSession } from "./useNewSession";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

// localStorage stub for readBool (skip-permissions).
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

function setup(sessions: ClaudeSession[] = []) {
	const refresh = vi.fn();
	return renderHook(() => {
		const configDirRef = useRef("/profile");
		const sessionsRef = useRef(sessions);
		const [standalone, setStandalone] = useState<string | null>(null);
		const ns = useNewSession({
			configDirRef,
			refresh,
			sessionsRef,
			setStandaloneSelectedId: setStandalone,
		});
		return { ns, standalone, refresh };
	});
}

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

beforeEach(() => {
	invokeMock.mockReset();
	memStore.clear();
});
afterEach(() => {
	vi.clearAllMocks();
});

describe("useNewSession", () => {
	test("handleNewSession invokes pty_spawn with tmpId and sets pendingPty", async () => {
		invokeMock.mockResolvedValue(undefined);
		const { result } = setup([makeSession("existing")]);
		await act(async () => {
			result.current.ns.handleNewSession("/home/me");
		});
		const spawnCall = invokeMock.mock.calls.find((c) => c[0] === "pty_spawn");
		expect(spawnCall).toBeDefined();
		const args = spawnCall?.[1] as Record<string, unknown>;
		expect(args.id).toMatch(/^new-\d+$/);
		expect(args.cwd).toBe("/home/me");
		expect(args.rows).toBe(24);
		expect(args.cols).toBe(80);
		expect(args.resume).toBe(false);
		expect(args.cmd).toBeNull();
		expect(args.skipPermissions).toBe(false);
		expect(args.configDir).toBe("/profile");
		expect(result.current.ns.pendingPty?.tmpId).toBe(args.id);
		expect(result.current.ns.pendingPty?.cwd).toBe("/home/me");
		expect(result.current.ns.pendingPty?.existingIds.has("existing")).toBe(true);
		expect(result.current.standalone).toBe(args.id);
	});

	test("reads skipPermissions from localStorage", async () => {
		memStore.set("skip-permissions", "true");
		invokeMock.mockResolvedValue(undefined);
		const { result } = setup();
		await act(async () => {
			result.current.ns.handleNewSession("/x");
		});
		const spawn = invokeMock.mock.calls.find((c) => c[0] === "pty_spawn");
		expect((spawn?.[1] as { skipPermissions: boolean }).skipPermissions).toBe(true);
	});

	test("kills prior pendingPty before spawning a new one", async () => {
		invokeMock.mockResolvedValue(undefined);
		const { result } = setup();
		await act(async () => {
			result.current.ns.handleNewSession("/first");
			await flush();
		});
		const firstTmp = result.current.ns.pendingPty?.tmpId;
		expect(firstTmp).toBeTruthy();
		invokeMock.mockClear();
		await act(async () => {
			result.current.ns.handleNewSession("/second");
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledWith("pty_kill", { id: firstTmp });
	});

	test("calls refresh after successful spawn", async () => {
		invokeMock.mockResolvedValue(undefined);
		const { result } = setup();
		await act(async () => {
			result.current.ns.handleNewSession("/x");
			await flush();
		});
		expect(result.current.refresh).toHaveBeenCalled();
	});

	test("rolls back pendingPty and selection on spawn failure", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_spawn") {
				return Promise.reject(new Error("spawn failed"));
			}
			return Promise.resolve(undefined);
		});
		const { result } = setup();
		await act(async () => {
			result.current.ns.handleNewSession("/x");
			await flush();
		});
		expect(result.current.ns.pendingPty).toBeNull();
		expect(result.current.standalone).toBeNull();
		consoleSpy.mockRestore();
	});

	test("rollback preserves a newer pendingPty if user clicked again mid-failure", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		// tmpId derives from Date.now(); under coverage the two spawn calls can
		// land in the same millisecond and collide. Force distinct timestamps.
		let nowCounter = 1_000_000;
		const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => ++nowCounter);
		let rejectFirst!: (e: Error) => void;
		invokeMock.mockImplementationOnce(() => Promise.resolve()); // initial pty_kill if any (none)
		// Configure: first pty_spawn rejects (delayed), then pty_kill resolves, then pty_spawn resolves.
		invokeMock.mockReset();
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_spawn") {
				// First call rejects, second resolves.
				if (!rejectFirst) {
					return new Promise<void>((_res, rej) => {
						rejectFirst = rej;
					});
				}
				return Promise.resolve();
			}
			return Promise.resolve();
		});
		const { result } = setup();
		await act(async () => {
			result.current.ns.handleNewSession("/a");
			await flush();
		});
		const firstTmp = result.current.ns.pendingPty?.tmpId;
		expect(firstTmp).toBeTruthy();
		// Spawn a second session BEFORE the first one's failure resolves.
		await act(async () => {
			result.current.ns.handleNewSession("/b");
			await flush();
		});
		const secondTmp = result.current.ns.pendingPty?.tmpId;
		expect(secondTmp).not.toBe(firstTmp);
		// Now resolve the original failure — should NOT clobber the new pending.
		await act(async () => {
			rejectFirst(new Error("late failure"));
			await flush();
		});
		expect(result.current.ns.pendingPty?.tmpId).toBe(secondTmp);
		consoleSpy.mockRestore();
		nowSpy.mockRestore();
	});
});
