import { act, renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import type { ClaudeSession, PaneGroup } from "../types";
import { useRenameState } from "./useRenameState";

function makeSession(id: string, displayName: string | null = null): ClaudeSession {
	return {
		pid: 0,
		cwd: "/x",
		project_name: "proj",
		started_at: 0,
		last_modified: 0,
		status: "offline",
		display_name: displayName,
		git_branch: null,
		pending_rename: null,
		message_count: 0,
		session_id: id,
	};
}

function makeGroup(id: string, name: string): PaneGroup {
	return { id, name, layout: "2x1", slots: [null, null] };
}

describe("useRenameState — session rename", () => {
	test("initial state is idle (no rename open)", () => {
		const { result } = renderHook(() => useRenameState());
		expect(result.current.session.id).toBe(null);
		expect(result.current.session.value).toBe("");
		expect(result.current.anyOpen).toBe(false);
	});

	test("start() with displayName uses displayName", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.session.start(makeSession("s1", "My Display")));
		expect(result.current.session.id).toBe("s1");
		expect(result.current.session.value).toBe("My Display");
		expect(result.current.anyOpen).toBe(true);
	});

	test("start() falls back to project_name when displayName is null", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.session.start(makeSession("s1", null)));
		expect(result.current.session.value).toBe("proj");
	});

	test("setValue updates draft without changing id", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.session.start(makeSession("s1", "X")));
		act(() => result.current.session.setValue("edited"));
		expect(result.current.session.id).toBe("s1");
		expect(result.current.session.value).toBe("edited");
	});

	test("cancel clears id (anyOpen → false when group is also closed)", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.session.start(makeSession("s1", "X")));
		act(() => result.current.session.cancel());
		expect(result.current.session.id).toBe(null);
		expect(result.current.anyOpen).toBe(false);
	});

	test("start-twice replaces the rename target", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.session.start(makeSession("s1", "First")));
		act(() => result.current.session.start(makeSession("s2", "Second")));
		expect(result.current.session.id).toBe("s2");
		expect(result.current.session.value).toBe("Second");
	});
});

describe("useRenameState — group rename", () => {
	test("group.start() seeds id + value from the group", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.group.start(makeGroup("g1", "My Group")));
		expect(result.current.group.id).toBe("g1");
		expect(result.current.group.value).toBe("My Group");
		expect(result.current.anyOpen).toBe(true);
	});

	test("group.cancel clears id", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.group.start(makeGroup("g1", "X")));
		act(() => result.current.group.cancel());
		expect(result.current.group.id).toBe(null);
	});

	test("session and group rename are independent", () => {
		const { result } = renderHook(() => useRenameState());
		act(() => result.current.session.start(makeSession("s1", "A")));
		act(() => result.current.group.start(makeGroup("g1", "B")));
		expect(result.current.session.id).toBe("s1");
		expect(result.current.group.id).toBe("g1");
		expect(result.current.anyOpen).toBe(true);
		act(() => result.current.session.cancel());
		// group still open
		expect(result.current.anyOpen).toBe(true);
		act(() => result.current.group.cancel());
		expect(result.current.anyOpen).toBe(false);
	});
});

describe("useRenameState — stable callback identity", () => {
	test("start and cancel are stable across renders", () => {
		const { result, rerender } = renderHook(() => useRenameState());
		const startBefore = result.current.session.start;
		const cancelBefore = result.current.session.cancel;
		rerender();
		expect(result.current.session.start).toBe(startBefore);
		expect(result.current.session.cancel).toBe(cancelBefore);
	});
});
