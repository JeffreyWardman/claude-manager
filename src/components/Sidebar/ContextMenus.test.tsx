import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { ClaudeSession, PaneGroup } from "../../types";
import { MenuItem } from "../MenuItem";
import { GroupContextMenu, GroupSlotContextMenu, SessionContextMenu } from "./ContextMenus";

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
		display_name: "S",
		git_branch: null,
		pending_rename: null,
		message_count: 0,
		...overrides,
	};
}

function makeGroup(overrides: Partial<PaneGroup> = {}): PaneGroup {
	return {
		id: "g1",
		name: "G1",
		layout: "2x1",
		slots: [null, null],
		...overrides,
	};
}

describe("GroupContextMenu", () => {
	test("renders Rename and Delete options", () => {
		render(
			<GroupContextMenu
				x={10}
				y={10}
				groupId="g1"
				groups={[makeGroup()]}
				onRename={vi.fn()}
				onDelete={vi.fn()}
				onClose={vi.fn()}
			/>,
		);
		expect(screen.getByRole("menuitem", { name: "Rename" })).toBeTruthy();
		expect(screen.getByRole("menuitem", { name: "Delete group" })).toBeTruthy();
	});

	test("Rename click fires onRename with group object and closes", () => {
		const onRename = vi.fn();
		const onClose = vi.fn();
		const group = makeGroup({ id: "g1", name: "Hi" });
		render(
			<GroupContextMenu
				x={0}
				y={0}
				groupId="g1"
				groups={[group]}
				onRename={onRename}
				onDelete={vi.fn()}
				onClose={onClose}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
		expect(onRename).toHaveBeenCalledWith(group);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("Rename click with unknown groupId still calls onClose", () => {
		const onRename = vi.fn();
		const onClose = vi.fn();
		render(
			<GroupContextMenu
				x={0}
				y={0}
				groupId="missing"
				groups={[makeGroup({ id: "g1" })]}
				onRename={onRename}
				onDelete={vi.fn()}
				onClose={onClose}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
		expect(onRename).not.toHaveBeenCalled();
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("Delete click fires onDelete with groupId and closes", () => {
		const onDelete = vi.fn();
		const onClose = vi.fn();
		render(
			<GroupContextMenu
				x={0}
				y={0}
				groupId="gx"
				groups={[]}
				onRename={vi.fn()}
				onDelete={onDelete}
				onClose={onClose}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Delete group" }));
		expect(onDelete).toHaveBeenCalledWith("gx");
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe("GroupSlotContextMenu", () => {
	test("renders Rename + Remove from group items", () => {
		render(
			<GroupSlotContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				onRenameSession={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={() => null}
			/>,
		);
		expect(screen.getByRole("menuitem", { name: "Rename" })).toBeTruthy();
		expect(screen.getByRole("menuitem", { name: "Remove from group" })).toBeTruthy();
	});

	test("Rename fires onRenameSession with the session and closes", () => {
		const onRenameSession = vi.fn();
		const onClose = vi.fn();
		const session = makeSession({ session_id: "s1" });
		render(
			<GroupSlotContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[session]}
				onRenameSession={onRenameSession}
				onRemoveFromGroup={vi.fn()}
				onClose={onClose}
				sessionActions={() => null}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
		expect(onRenameSession).toHaveBeenCalledWith(session);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("Rename with unknown sessionId still closes", () => {
		const onRenameSession = vi.fn();
		const onClose = vi.fn();
		render(
			<GroupSlotContextMenu
				x={0}
				y={0}
				sessionId="missing"
				sessions={[]}
				onRenameSession={onRenameSession}
				onRemoveFromGroup={vi.fn()}
				onClose={onClose}
				sessionActions={() => null}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
		expect(onRenameSession).not.toHaveBeenCalled();
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("Remove from group fires onRemoveFromGroup with sessionId and closes", () => {
		const onRemoveFromGroup = vi.fn();
		const onClose = vi.fn();
		render(
			<GroupSlotContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				onRenameSession={vi.fn()}
				onRemoveFromGroup={onRemoveFromGroup}
				onClose={onClose}
				sessionActions={() => null}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Remove from group" }));
		expect(onRemoveFromGroup).toHaveBeenCalledWith("s1");
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("sessionActions receives session and close, rendered when session exists", () => {
		const onClose = vi.fn();
		const sessionActions = vi.fn((s: ClaudeSession, close: () => void) => (
			<MenuItem
				onClick={() => {
					close();
				}}
			>
				Action for {s.session_id}
			</MenuItem>
		));
		render(
			<GroupSlotContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				onRenameSession={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={onClose}
				sessionActions={sessionActions}
			/>,
		);
		expect(sessionActions).toHaveBeenCalled();
		fireEvent.click(screen.getByRole("menuitem", { name: /Action for s1/ }));
		expect(onClose).toHaveBeenCalled();
	});

	test("sessionActions not rendered when session is missing", () => {
		const sessionActions = vi.fn(() => <MenuItem onClick={() => {}}>Hidden</MenuItem>);
		render(
			<GroupSlotContextMenu
				x={0}
				y={0}
				sessionId="missing"
				sessions={[]}
				onRenameSession={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={sessionActions}
			/>,
		);
		expect(sessionActions).not.toHaveBeenCalled();
		expect(screen.queryByText("Hidden")).toBeNull();
	});
});

describe("SessionContextMenu", () => {
	test("renders null when session is missing", () => {
		const { container } = render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="missing"
				sessions={[]}
				groups={[]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={() => null}
			/>,
		);
		expect(container.firstChild).toBeNull();
	});

	test("renders sessionActions when no groups exist", () => {
		const sessionActions = vi.fn((s: ClaudeSession) => (
			<MenuItem onClick={() => {}}>X-{s.session_id}</MenuItem>
		));
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				groups={[]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={sessionActions}
			/>,
		);
		expect(screen.getByText("X-s1")).toBeTruthy();
		expect(screen.queryByText(/Add to/)).toBeNull();
	});

	test("renders 'Add to <group>' items for groups that don't contain this session", () => {
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				groups={[
					makeGroup({ id: "g1", name: "Alpha", slots: [null, null] }),
					makeGroup({ id: "g2", name: "Beta", slots: ["s1", null] }),
				]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={() => null}
			/>,
		);
		expect(screen.getByRole("menuitem", { name: "Add to Alpha" })).toBeTruthy();
		expect(screen.queryByRole("menuitem", { name: "Add to Beta" })).toBeNull();
	});

	test("Add to group click fires onAddToGroup(groupId, sessionId) and closes", () => {
		const onAddToGroup = vi.fn();
		const onClose = vi.fn();
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				groups={[makeGroup({ id: "g1", name: "Alpha" })]}
				onAddToGroup={onAddToGroup}
				onRemoveFromGroup={vi.fn()}
				onClose={onClose}
				sessionActions={() => null}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Add to Alpha" }));
		expect(onAddToGroup).toHaveBeenCalledWith("g1", "s1");
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("Remove from group rendered only when session is in some group", () => {
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				groups={[makeGroup({ id: "g1", name: "A", slots: ["s1", null] })]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={() => null}
			/>,
		);
		expect(screen.getByRole("menuitem", { name: "Remove from group" })).toBeTruthy();
	});

	test("Remove from group hidden when session is in no group", () => {
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				groups={[makeGroup({ id: "g1", name: "A", slots: [null, null] })]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={vi.fn()}
				sessionActions={() => null}
			/>,
		);
		expect(screen.queryByRole("menuitem", { name: "Remove from group" })).toBeNull();
	});

	test("Remove from group click fires onRemoveFromGroup and closes", () => {
		const onRemoveFromGroup = vi.fn();
		const onClose = vi.fn();
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[makeSession({ session_id: "s1" })]}
				groups={[makeGroup({ id: "g1", name: "A", slots: ["s1"] })]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={onRemoveFromGroup}
				onClose={onClose}
				sessionActions={() => null}
			/>,
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Remove from group" }));
		expect(onRemoveFromGroup).toHaveBeenCalledWith("s1");
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("sessionActions is invoked with session and onClose", () => {
		const onClose = vi.fn();
		const session = makeSession({ session_id: "s1" });
		const sessionActions = vi.fn((s: ClaudeSession, close: () => void) => (
			<MenuItem
				onClick={() => {
					close();
				}}
			>
				Run-{s.session_id}
			</MenuItem>
		));
		render(
			<SessionContextMenu
				x={0}
				y={0}
				sessionId="s1"
				sessions={[session]}
				groups={[]}
				onAddToGroup={vi.fn()}
				onRemoveFromGroup={vi.fn()}
				onClose={onClose}
				sessionActions={sessionActions}
			/>,
		);
		expect(sessionActions).toHaveBeenCalledWith(session, expect.any(Function));
		fireEvent.click(screen.getByRole("menuitem", { name: /Run-s1/ }));
		expect(onClose).toHaveBeenCalled();
	});
});
