import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClaudeSession } from "../types";
import type { ActivityState } from "./usePtyActivity";

const sendRenameToPty = vi.fn();

vi.mock("../utils", async () => {
	const actual = await vi.importActual<typeof import("../utils")>("../utils");
	return {
		...actual,
		sendRenameToPty: (id: string, name: string) => sendRenameToPty(id, name),
	};
});

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn(() => Promise.resolve()),
}));

import { usePendingRenameFlush } from "./usePendingRenameFlush";

function makeSession(id: string, pending: string | null = null): ClaudeSession {
	return {
		pid: 0,
		session_id: id,
		cwd: "/x",
		project_name: "proj",
		started_at: 0,
		last_modified: 0,
		status: "offline",
		display_name: null,
		git_branch: null,
		pending_rename: pending,
		message_count: 0,
	};
}

describe("usePendingRenameFlush", () => {
	beforeEach(() => {
		sendRenameToPty.mockReset();
		sendRenameToPty.mockResolvedValue(undefined);
	});
	afterEach(() => {
		vi.clearAllMocks();
	});

	test("fires sendRenameToPty on computing→waiting transition", async () => {
		const sessions = [makeSession("a", "new-name")];
		const alivePtys = new Set(["a"]);
		const refresh = vi.fn();

		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				usePendingRenameFlush(map, sessions, alivePtys, refresh),
			{ initialProps: { map: new Map<string, ActivityState>([["a", "computing"]]) } },
		);
		expect(sendRenameToPty).not.toHaveBeenCalled();

		rerender({ map: new Map<string, ActivityState>([["a", "waiting"]]) });
		expect(sendRenameToPty).toHaveBeenCalledTimes(1);
		expect(sendRenameToPty).toHaveBeenCalledWith("a", "new-name");
		await waitFor(() => expect(refresh).toHaveBeenCalled());
	});

	test("does not fire when alivePtys lacks the id", () => {
		const sessions = [makeSession("a", "new-name")];
		const alivePtys = new Set<string>();
		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				usePendingRenameFlush(map, sessions, alivePtys, vi.fn()),
			{ initialProps: { map: new Map<string, ActivityState>([["a", "computing"]]) } },
		);
		rerender({ map: new Map<string, ActivityState>([["a", "waiting"]]) });
		expect(sendRenameToPty).not.toHaveBeenCalled();
	});

	test("does not fire when pending_rename is null", () => {
		const sessions = [makeSession("a", null)];
		const alivePtys = new Set(["a"]);
		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				usePendingRenameFlush(map, sessions, alivePtys, vi.fn()),
			{ initialProps: { map: new Map<string, ActivityState>([["a", "computing"]]) } },
		);
		rerender({ map: new Map<string, ActivityState>([["a", "waiting"]]) });
		expect(sendRenameToPty).not.toHaveBeenCalled();
	});

	test("does not fire when prev state was already waiting", () => {
		const sessions = [makeSession("a", "x")];
		const alivePtys = new Set(["a"]);
		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				usePendingRenameFlush(map, sessions, alivePtys, vi.fn()),
			{ initialProps: { map: new Map<string, ActivityState>([["a", "waiting"]]) } },
		);
		// First render with waiting — fires because prev was empty Map.
		expect(sendRenameToPty).toHaveBeenCalledTimes(1);
		sendRenameToPty.mockClear();
		// Subsequent rerender with same waiting state — must NOT re-fire.
		rerender({ map: new Map<string, ActivityState>([["a", "waiting"]]) });
		expect(sendRenameToPty).not.toHaveBeenCalled();
	});

	test("only fires for sessions that transitioned (multi-session)", () => {
		const sessions = [makeSession("a", "name-a"), makeSession("b", "name-b")];
		const alivePtys = new Set(["a", "b"]);
		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				usePendingRenameFlush(map, sessions, alivePtys, vi.fn()),
			{
				initialProps: {
					map: new Map<string, ActivityState>([
						["a", "computing"],
						["b", "waiting"],
					]),
				},
			},
		);
		sendRenameToPty.mockClear();
		// a: computing→waiting (should fire). b: still waiting (should NOT).
		rerender({
			map: new Map<string, ActivityState>([
				["a", "waiting"],
				["b", "waiting"],
			]),
		});
		expect(sendRenameToPty).toHaveBeenCalledTimes(1);
		expect(sendRenameToPty).toHaveBeenCalledWith("a", "name-a");
	});

	test("does not crash when sendRenameToPty rejects", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		sendRenameToPty.mockRejectedValueOnce(new Error("boom"));
		const sessions = [makeSession("a", "x")];
		const alivePtys = new Set(["a"]);
		const refresh = vi.fn();
		const { rerender } = renderHook(
			({ map }: { map: Map<string, ActivityState> }) =>
				usePendingRenameFlush(map, sessions, alivePtys, refresh),
			{ initialProps: { map: new Map<string, ActivityState>([["a", "computing"]]) } },
		);
		rerender({ map: new Map<string, ActivityState>([["a", "waiting"]]) });
		await waitFor(() => expect(errorSpy).toHaveBeenCalled());
		expect(refresh).not.toHaveBeenCalled();
		errorSpy.mockRestore();
	});
});
