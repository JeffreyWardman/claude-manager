import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import type { ActivityState } from "../../hooks/usePtyActivity";
import type { SessionRename } from "../../hooks/useRenameState";
import type { ClaudeSession } from "../../types";
import { GroupSlot } from "./GroupSlot";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn().mockResolvedValue(undefined),
}));

function makeSession(overrides: Partial<ClaudeSession> = {}): ClaudeSession {
	return {
		pid: 1,
		session_id: "s1",
		cwd: "/x",
		project_name: "proj",
		started_at: 0,
		last_modified: 0,
		status: "active",
		display_name: "My Sess",
		git_branch: null,
		pending_rename: null,
		message_count: 0,
		...overrides,
	};
}

function makeRename(overrides: Partial<SessionRename> = {}): SessionRename {
	return {
		id: null,
		value: "",
		inputRef: createRef<HTMLInputElement>(),
		start: vi.fn(),
		cancel: vi.fn(),
		setValue: vi.fn(),
		...overrides,
	};
}

interface Overrides {
	groupId?: string;
	slotIdx?: number;
	session?: ClaudeSession | null;
	isActiveGroup?: boolean;
	isSlotSelected?: boolean;
	rename?: SessionRename;
	activityMap?: Map<string, ActivityState>;
	unreadSessions?: Set<string>;
	onActivate?: (groupId: string, slotIdx: number) => void;
	onHoverSlot?: (idx: number | null) => void;
	onStartRename?: (s: ClaudeSession) => void;
	onContextMenu?: (id: string, x: number, y: number) => void;
	onCommitRename?: (id: string) => void;
}

function renderSlot(o: Overrides = {}) {
	const props = {
		groupId: o.groupId ?? "g1",
		slotIdx: o.slotIdx ?? 0,
		session: o.session === undefined ? makeSession() : o.session,
		isActiveGroup: o.isActiveGroup ?? false,
		isSlotSelected: o.isSlotSelected ?? false,
		rename: o.rename ?? makeRename(),
		activityMap: o.activityMap ?? new Map<string, ActivityState>(),
		unreadSessions: o.unreadSessions ?? new Set<string>(),
		onActivate: o.onActivate ?? vi.fn(),
		onHoverSlot: o.onHoverSlot ?? vi.fn(),
		onStartRename: o.onStartRename ?? vi.fn(),
		onContextMenu: o.onContextMenu ?? vi.fn(),
		onCommitRename: o.onCommitRename ?? vi.fn(),
	};
	render(<GroupSlot {...props} />);
	return props;
}

describe("GroupSlot - empty slot", () => {
	test("renders 'empty' placeholder when session is null", () => {
		renderSlot({ session: null });
		expect(screen.getByText("empty")).toBeTruthy();
	});

	test("renders slot number (1-based)", () => {
		renderSlot({ session: null, slotIdx: 2 });
		expect(screen.getByText("3")).toBeTruthy();
	});

	test("click on empty slot does not call onActivate", () => {
		const onActivate = vi.fn();
		renderSlot({ session: null, onActivate });
		fireEvent.click(screen.getByRole("button"));
		expect(onActivate).not.toHaveBeenCalled();
	});

	test("Enter on empty slot does not call onActivate", () => {
		const onActivate = vi.fn();
		renderSlot({ session: null, onActivate });
		fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
		expect(onActivate).not.toHaveBeenCalled();
	});

	test("double click on empty slot does not call onStartRename", () => {
		const onStartRename = vi.fn();
		renderSlot({ session: null, onStartRename });
		fireEvent.doubleClick(screen.getByRole("button"));
		expect(onStartRename).not.toHaveBeenCalled();
	});

	test("right-click on empty slot does not fire onContextMenu (no handler attached)", () => {
		const onContextMenu = vi.fn();
		renderSlot({ session: null, onContextMenu });
		fireEvent.contextMenu(screen.getByRole("button"));
		expect(onContextMenu).not.toHaveBeenCalled();
	});
});

describe("GroupSlot - filled slot", () => {
	test("renders session display name", () => {
		renderSlot({ session: makeSession({ display_name: "Hello" }) });
		expect(screen.getByText("Hello")).toBeTruthy();
	});

	test("falls back to project_name-<sid prefix> when display_name is null", () => {
		renderSlot({ session: makeSession({ display_name: null, project_name: "proj-x" }) });
		expect(screen.getByText(/^proj-x-/)).toBeTruthy();
	});

	test("renders a status dot for the session", () => {
		renderSlot();
		expect(screen.getByRole("status")).toBeTruthy();
	});

	test("click fires onActivate with groupId and slotIdx", () => {
		const onActivate = vi.fn();
		renderSlot({ onActivate, groupId: "gA", slotIdx: 1 });
		fireEvent.click(screen.getByRole("button"));
		expect(onActivate).toHaveBeenCalledWith("gA", 1);
	});

	test("Enter fires onActivate", () => {
		const onActivate = vi.fn();
		renderSlot({ onActivate, groupId: "g", slotIdx: 0 });
		fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
		expect(onActivate).toHaveBeenCalledWith("g", 0);
	});

	test("Space fires onActivate", () => {
		const onActivate = vi.fn();
		renderSlot({ onActivate });
		fireEvent.keyDown(screen.getByRole("button"), { key: " " });
		expect(onActivate).toHaveBeenCalledTimes(1);
	});

	test("double click fires onStartRename with the session", () => {
		const onStartRename = vi.fn();
		const session = makeSession();
		renderSlot({ onStartRename, session });
		fireEvent.doubleClick(screen.getByRole("button"));
		expect(onStartRename).toHaveBeenCalledWith(session);
	});

	test("context menu fires onContextMenu with id and coords", () => {
		const onContextMenu = vi.fn();
		renderSlot({ onContextMenu, session: makeSession({ session_id: "abc" }) });
		fireEvent.contextMenu(screen.getByRole("button"), { clientX: 11, clientY: 22 });
		expect(onContextMenu).toHaveBeenCalledWith("abc", 11, 22);
	});

	test("Shift+F10 opens context menu anchored at slot's bottom-left", () => {
		const onContextMenu = vi.fn();
		renderSlot({ onContextMenu, session: makeSession({ session_id: "ksess" }) });
		const slot = screen.getByRole("button");
		slot.getBoundingClientRect = () =>
			({ left: 50, bottom: 80, top: 56, right: 200, width: 150, height: 24 }) as DOMRect;
		fireEvent.keyDown(slot, { key: "F10", shiftKey: true });
		expect(onContextMenu).toHaveBeenCalledWith("ksess", 58, 80);
	});

	test("ContextMenu key on empty slot is a no-op", () => {
		const onContextMenu = vi.fn();
		renderSlot({ session: null, onContextMenu });
		fireEvent.keyDown(screen.getByRole("button"), { key: "ContextMenu" });
		expect(onContextMenu).not.toHaveBeenCalled();
	});

	test("mouse enter on filled slot in active group fires onHoverSlot with idx", () => {
		const onHoverSlot = vi.fn();
		renderSlot({ onHoverSlot, isActiveGroup: true, slotIdx: 3 });
		fireEvent.mouseEnter(screen.getByRole("button"));
		expect(onHoverSlot).toHaveBeenCalledWith(3);
	});

	test("mouse leave fires onHoverSlot with null", () => {
		const onHoverSlot = vi.fn();
		renderSlot({ onHoverSlot, isActiveGroup: true });
		fireEvent.mouseLeave(screen.getByRole("button"));
		expect(onHoverSlot).toHaveBeenCalledWith(null);
	});

	test("mouse enter swaps background when not selected", () => {
		renderSlot();
		const slot = screen.getByRole("button");
		fireEvent.mouseEnter(slot);
		expect(slot.style.background).toBe("var(--item-hover)");
	});

	test("isSlotSelected uses selected background", () => {
		renderSlot({ isSlotSelected: true });
		const slot = screen.getByRole("button");
		expect(slot.style.background).toContain("item-selected");
	});

	test("isSlotSelected=true exposes aria-current='true'", () => {
		renderSlot({ isSlotSelected: true });
		expect(screen.getByRole("button").getAttribute("aria-current")).toBe("true");
	});

	test("isSlotSelected=false has no aria-current", () => {
		renderSlot({ isSlotSelected: false });
		expect(screen.getByRole("button").getAttribute("aria-current")).toBeNull();
	});
});

describe("GroupSlot - rename mode", () => {
	test("renders RenameInput when rename.id matches the session", () => {
		const rename = makeRename({ id: "s1", value: "draft" });
		renderSlot({ rename });
		expect(screen.getByLabelText("Session name")).toBeTruthy();
		expect(screen.queryByText("My Sess")).toBeNull();
	});

	test("Enter inside RenameInput commits with sessionId", () => {
		const rename = makeRename({ id: "s1", value: "draft" });
		const onCommitRename = vi.fn();
		renderSlot({ rename, onCommitRename });
		fireEvent.keyDown(screen.getByLabelText("Session name"), { key: "Enter" });
		expect(onCommitRename).toHaveBeenCalledWith("s1");
	});
});
