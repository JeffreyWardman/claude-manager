import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClaudeSession } from "../types";
import { type UseSidebarKeyboardNavArgs, useSidebarKeyboardNav } from "./useSidebarKeyboardNav";

function makeSession(id: string): ClaudeSession {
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
		pending_rename: null,
		message_count: 0,
	};
}

function dispatchKey(key: string, target?: HTMLElement): void {
	const ev = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
	(target ?? document.body).dispatchEvent(ev);
}

function setup(overrides: Partial<UseSidebarKeyboardNavArgs> = {}) {
	const sessions = overrides.sessions ?? [makeSession("a"), makeSession("b"), makeSession("c")];
	const filteredSessions = overrides.filteredSessions ?? sessions;
	// vi.fn() typed explicitly so `.mock` is reachable when the caller didn't
	// override (TS otherwise widens to the union with the prop type).
	const onSelect = vi.fn(overrides.onSelect ?? (() => {}));
	const startRename = vi.fn(overrides.startRename ?? (() => {}));
	const scrollIntoView = vi.fn();
	const itemMap = new Map<string, HTMLDivElement>();
	for (const s of filteredSessions) {
		const div = document.createElement("div");
		div.scrollIntoView = scrollIntoView;
		itemMap.set(s.session_id, div);
	}
	const args: UseSidebarKeyboardNavArgs = {
		sessions,
		filteredSessions,
		// Respect explicit `null` overrides; `??` would coerce them to "a".
		selectedId: "selectedId" in overrides ? (overrides.selectedId ?? null) : "a",
		anyRenameOpen: overrides.anyRenameOpen ?? false,
		itemRefs: { current: itemMap } as React.RefObject<Map<string, HTMLDivElement>>,
		onSelect,
		startRename,
	};
	const { rerender, unmount } = renderHook(() => useSidebarKeyboardNav(args));
	return { args, onSelect, startRename, scrollIntoView, rerender, unmount };
}

describe("useSidebarKeyboardNav", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});
	afterEach(() => {
		document.body.innerHTML = "";
	});

	test("ArrowDown moves selection forward", () => {
		const { onSelect, scrollIntoView } = setup({ selectedId: "a" });
		dispatchKey("ArrowDown");
		expect(onSelect).toHaveBeenCalledTimes(1);
		expect(onSelect.mock.calls[0][0].session_id).toBe("b");
		expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
	});

	test("ArrowUp moves selection backward", () => {
		const { onSelect } = setup({ selectedId: "b" });
		dispatchKey("ArrowUp");
		expect(onSelect.mock.calls[0][0].session_id).toBe("a");
	});

	test("ArrowDown at end of list clamps", () => {
		const { onSelect } = setup({ selectedId: "c" });
		dispatchKey("ArrowDown");
		expect(onSelect.mock.calls[0][0].session_id).toBe("c");
	});

	test("ArrowUp at start of list clamps", () => {
		const { onSelect } = setup({ selectedId: "a" });
		dispatchKey("ArrowUp");
		expect(onSelect.mock.calls[0][0].session_id).toBe("a");
	});

	test("Enter on selected session starts rename", () => {
		const { startRename } = setup({ selectedId: "b" });
		dispatchKey("Enter");
		expect(startRename).toHaveBeenCalledTimes(1);
		expect(startRename.mock.calls[0][0].session_id).toBe("b");
	});

	test("Enter with no selectedId is a no-op", () => {
		const { startRename } = setup({ selectedId: null });
		dispatchKey("Enter");
		expect(startRename).not.toHaveBeenCalled();
	});

	test("Enter when selectedId not in sessions is a no-op", () => {
		const { startRename } = setup({ selectedId: "missing" });
		dispatchKey("Enter");
		expect(startRename).not.toHaveBeenCalled();
	});

	test("bails when target is INPUT", () => {
		const input = document.createElement("input");
		document.body.append(input);
		const { onSelect, startRename } = setup();
		dispatchKey("ArrowDown", input);
		dispatchKey("Enter", input);
		expect(onSelect).not.toHaveBeenCalled();
		expect(startRename).not.toHaveBeenCalled();
	});

	test("bails when target is TEXTAREA", () => {
		const ta = document.createElement("textarea");
		document.body.append(ta);
		const { onSelect, startRename } = setup();
		dispatchKey("ArrowDown", ta);
		dispatchKey("Enter", ta);
		expect(onSelect).not.toHaveBeenCalled();
		expect(startRename).not.toHaveBeenCalled();
	});

	test("bails on Enter when target is BUTTON", () => {
		const btn = document.createElement("button");
		document.body.append(btn);
		const { startRename, onSelect } = setup();
		dispatchKey("Enter", btn);
		expect(startRename).not.toHaveBeenCalled();
		// ArrowDown on a button is still allowed by the hook (no BUTTON-tag bail for arrow keys).
		dispatchKey("ArrowDown", btn);
		expect(onSelect).toHaveBeenCalled();
	});

	test("bails on arrow keys when target is inside .xterm", () => {
		const xterm = document.createElement("div");
		xterm.className = "xterm";
		const child = document.createElement("span");
		xterm.append(child);
		document.body.append(xterm);
		const { onSelect } = setup();
		dispatchKey("ArrowDown", child);
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("bails on Enter when target is inside .xterm", () => {
		const xterm = document.createElement("div");
		xterm.className = "xterm";
		const child = document.createElement("span");
		xterm.append(child);
		document.body.append(xterm);
		const { startRename } = setup();
		dispatchKey("Enter", child);
		expect(startRename).not.toHaveBeenCalled();
	});

	test("bails when anyRenameOpen is true", () => {
		const { onSelect, startRename } = setup({ anyRenameOpen: true });
		dispatchKey("ArrowDown");
		dispatchKey("Enter");
		expect(onSelect).not.toHaveBeenCalled();
		expect(startRename).not.toHaveBeenCalled();
	});

	test("idx === -1 (selectedId not in filteredSessions) is a no-op on arrow keys", () => {
		const sessions = [makeSession("a"), makeSession("b")];
		const { onSelect } = setup({
			sessions,
			filteredSessions: [makeSession("a")],
			selectedId: "b",
		});
		dispatchKey("ArrowDown");
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("unrelated keys are ignored", () => {
		const { onSelect, startRename } = setup();
		dispatchKey("x");
		expect(onSelect).not.toHaveBeenCalled();
		expect(startRename).not.toHaveBeenCalled();
	});

	test("listener removed on unmount", () => {
		const { onSelect, unmount } = setup();
		unmount();
		dispatchKey("ArrowDown");
		expect(onSelect).not.toHaveBeenCalled();
	});
});
