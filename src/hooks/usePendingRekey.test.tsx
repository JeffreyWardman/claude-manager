import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClaudeSession, PendingPty } from "../types";
import { usePendingRekey } from "./usePendingRekey";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

function makeSession(id: string, cwd: string): ClaudeSession {
	return {
		pid: 1,
		session_id: id,
		cwd,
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

async function flush(times = 6): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

function setup(initial: {
	pending: PendingPty | null;
	sessions: ClaudeSession[];
	standaloneId?: string | null;
}) {
	const refresh = vi.fn();
	const { result, rerender } = renderHook(
		({ pending, sessions, standaloneId }: typeof initial) => {
			const [pendingState, setPending] = useState<PendingPty | null>(pending);
			const [standalone, setStandalone] = useState<string | null>(standaloneId ?? null);
			usePendingRekey(pendingState, sessions, refresh, setPending, setStandalone);
			return { pendingState, standalone, setPending, setStandalone };
		},
		{ initialProps: initial },
	);
	return { result, rerender, refresh };
}

beforeEach(() => {
	invokeMock.mockReset();
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("usePendingRekey", () => {
	test("strict cwd match fires pty_rekey", () => {
		invokeMock.mockResolvedValue(undefined);
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		setup({ pending, sessions: [makeSession("real-uuid", "/x")] });
		expect(invokeMock).toHaveBeenCalledWith("pty_rekey", { from: "new-1", to: "real-uuid" });
	});

	test("no match: no rekey invoked; refresh polled every 200ms", async () => {
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { refresh } = setup({ pending, sessions: [] });
		expect(invokeMock).not.toHaveBeenCalled();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(200);
		});
		expect(refresh).toHaveBeenCalledTimes(1);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(400);
		});
		expect(refresh).toHaveBeenCalledTimes(3);
	});

	test("rekey success clears pendingPty and rewrites standaloneSelectedId", async () => {
		invokeMock.mockResolvedValue(undefined);
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { result } = setup({
			pending,
			sessions: [makeSession("real-uuid", "/x")],
			standaloneId: "new-1",
		});
		await act(async () => {
			await flush();
		});
		expect(result.current.pendingState).toBeNull();
		expect(result.current.standalone).toBe("real-uuid");
	});

	test("rekey failure kills the orphan PTY and clears pending", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_rekey") {
				return Promise.reject(new Error("no entry"));
			}
			return Promise.resolve(undefined);
		});
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { result } = setup({
			pending,
			sessions: [makeSession("real-uuid", "/x")],
			standaloneId: "new-1",
		});
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledWith("pty_kill", { id: "new-1" });
		expect(result.current.pendingState).toBeNull();
		expect(result.current.standalone).toBeNull();
		consoleSpy.mockRestore();
	});

	test("give-up timeout fires after 30s with no match; kills temp PTY", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		invokeMock.mockResolvedValue(undefined);
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { result } = setup({ pending, sessions: [], standaloneId: "new-1" });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(30_000);
		});
		expect(invokeMock).toHaveBeenCalledWith("pty_kill", { id: "new-1" });
		expect(result.current.pendingState).toBeNull();
		expect(result.current.standalone).toBeNull();
		consoleSpy.mockRestore();
	});

	test("no pendingPty: effect is a no-op", () => {
		setup({ pending: null, sessions: [] });
		expect(invokeMock).not.toHaveBeenCalled();
	});

	test("late rekey resolve when pendingPty has changed: keeps the newer tmpId", async () => {
		let resolveRekey!: () => void;
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_rekey") {
				return new Promise<void>((r) => {
					resolveRekey = r;
				});
			}
			return Promise.resolve(undefined);
		});
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { result } = setup({
			pending,
			sessions: [makeSession("real-uuid", "/x")],
			standaloneId: "new-1",
		});
		expect(invokeMock).toHaveBeenCalledWith("pty_rekey", { from: "new-1", to: "real-uuid" });
		// Before the rekey resolves, swap to a NEW pending PTY ("new-2") via setters.
		act(() => {
			result.current.setPending({ tmpId: "new-2", cwd: "/y", existingIds: new Set() });
			result.current.setStandalone("new-2");
		});
		resolveRekey();
		await act(async () => {
			await flush();
		});
		expect(result.current.pendingState?.tmpId).toBe("new-2");
		expect(result.current.standalone).toBe("new-2");
	});

	test("rekey failure when pendingPty has changed: leaves newer tmpId alone", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		let rejectRekey!: (e: Error) => void;
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_rekey") {
				return new Promise<void>((_res, rej) => {
					rejectRekey = rej;
				});
			}
			return Promise.resolve(undefined);
		});
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { result } = setup({
			pending,
			sessions: [makeSession("real-uuid", "/x")],
			standaloneId: "new-1",
		});
		act(() => {
			result.current.setPending({ tmpId: "new-2", cwd: "/y", existingIds: new Set() });
			result.current.setStandalone("new-2");
		});
		rejectRekey(new Error("late fail"));
		await act(async () => {
			await flush();
		});
		expect(result.current.pendingState?.tmpId).toBe("new-2");
		expect(result.current.standalone).toBe("new-2");
		consoleSpy.mockRestore();
	});

	test("in-flight guard prevents duplicate pty_rekey calls", async () => {
		let resolveRekey!: () => void;
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_rekey") {
				return new Promise<void>((r) => {
					resolveRekey = r;
				});
			}
			return Promise.resolve(undefined);
		});
		const pending: PendingPty = { tmpId: "new-1", cwd: "/x", existingIds: new Set() };
		const { rerender } = setup({ pending, sessions: [makeSession("real", "/x")] });
		expect(invokeMock).toHaveBeenCalledTimes(1);
		// Re-render with same inputs — match still found, but in-flight guard
		// must prevent a second pty_rekey invocation.
		rerender({ pending, sessions: [makeSession("real", "/x")] });
		expect(invokeMock).toHaveBeenCalledTimes(1);
		resolveRekey();
		await act(async () => {
			await flush();
		});
	});
});
