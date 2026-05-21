import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import type { SessionRename } from "../../hooks/useRenameState";
import type { ClaudeSession } from "../../types";
import { SessionRow } from "./SessionRow";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn().mockResolvedValue(undefined),
}));

function makeSession(overrides: Partial<ClaudeSession> = {}): ClaudeSession {
	return {
		pid: 1234,
		session_id: "s1",
		cwd: "/x",
		project_name: "proj",
		started_at: 0,
		last_modified: Date.now() - 60_000,
		status: "active",
		display_name: "My Session",
		git_branch: null,
		pending_rename: null,
		message_count: 5,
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
	session?: ClaudeSession;
	isSelected?: boolean;
	rename?: SessionRename;
	activity?: "computing" | "waiting" | undefined;
	unread?: boolean;
	registerRef?: (id: string, el: HTMLDivElement | null) => void;
	onSelect?: (s: ClaudeSession) => void;
	onStartRename?: (s: ClaudeSession) => void;
	onContextMenu?: (id: string, x: number, y: number) => void;
	onCommitRename?: (id: string) => void;
}

function renderRow(o: Overrides = {}) {
	const props = {
		session: o.session ?? makeSession(),
		isSelected: o.isSelected ?? false,
		rename: o.rename ?? makeRename(),
		activity: o.activity,
		unread: o.unread ?? false,
		registerRef: o.registerRef ?? vi.fn(),
		onSelect: o.onSelect ?? vi.fn(),
		onStartRename: o.onStartRename ?? vi.fn(),
		onContextMenu: o.onContextMenu ?? vi.fn(),
		onCommitRename: o.onCommitRename ?? vi.fn(),
	};
	render(<SessionRow {...props} />);
	return props;
}

describe("SessionRow - rendering", () => {
	test("renders display_name when present", () => {
		renderRow({ session: makeSession({ display_name: "Cool Name" }) });
		expect(screen.getByText("Cool Name")).toBeTruthy();
	});

	test("falls back to project_name-<sid prefix> when display_name is null", () => {
		renderRow({ session: makeSession({ display_name: null, project_name: "the-proj" }) });
		// sessionDisplayName format: `${project_name}-${session_id.slice(0,5)}`.
		expect(screen.getByText(/^the-proj-/)).toBeTruthy();
	});

	test("renders git branch chip when git_branch is set", () => {
		renderRow({
			session: makeSession({ git_branch: "feat/x", project_name: "myrepo" }),
		});
		expect(screen.getByText("myrepo/feat/x")).toBeTruthy();
	});

	test("does not render git branch chip when git_branch is null", () => {
		renderRow({ session: makeSession({ git_branch: null, project_name: "p" }) });
		expect(screen.queryByText(/^p\//)).toBeNull();
	});

	test("renders a status dot (role=status) for offline status by default", () => {
		renderRow({ session: makeSession({ status: "offline" }) });
		expect(screen.getByRole("status")).toBeTruthy();
	});

	test("selected row exposes aria-current='true'", () => {
		renderRow({ isSelected: true });
		expect(screen.getByRole("button").getAttribute("aria-current")).toBe("true");
	});

	test("unselected row has no aria-current", () => {
		renderRow({ isSelected: false });
		expect(screen.getByRole("button").getAttribute("aria-current")).toBeNull();
	});

	test("registerRef is invoked with sessionId on mount", () => {
		const registerRef = vi.fn();
		renderRow({ registerRef });
		expect(registerRef).toHaveBeenCalled();
		const firstArg = registerRef.mock.calls[0]?.[0];
		expect(firstArg).toBe("s1");
	});
});

describe("SessionRow - activity tints", () => {
	test("computing activity sets the orange tint background", () => {
		renderRow({ activity: "computing" });
		const row = screen.getByRole("button");
		expect(row.style.background).toContain("status-computing");
	});

	test("unread (no activity) sets the blue tint background", () => {
		renderRow({ unread: true });
		const row = screen.getByRole("button");
		expect(row.style.background).toContain("status-unread");
	});

	test("waiting activity sets the green tint background", () => {
		renderRow({ activity: "waiting" });
		const row = screen.getByRole("button");
		expect(row.style.background).toContain("status-waiting");
	});

	test("selected row uses item-selected background overriding tint", () => {
		renderRow({ isSelected: true, activity: "computing" });
		const row = screen.getByRole("button");
		expect(row.style.background).toContain("item-selected");
	});
});

describe("SessionRow - interactions", () => {
	test("click fires onSelect with the session", () => {
		const onSelect = vi.fn();
		const session = makeSession();
		renderRow({ session, onSelect });
		fireEvent.click(screen.getByRole("button"));
		expect(onSelect).toHaveBeenCalledWith(session);
	});

	test("Enter key fires onSelect", () => {
		const onSelect = vi.fn();
		const session = makeSession();
		renderRow({ session, onSelect });
		fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
		expect(onSelect).toHaveBeenCalledWith(session);
	});

	test("Space key fires onSelect", () => {
		const onSelect = vi.fn();
		const session = makeSession();
		renderRow({ session, onSelect });
		fireEvent.keyDown(screen.getByRole("button"), { key: " " });
		expect(onSelect).toHaveBeenCalledWith(session);
	});

	test("double click fires onStartRename", () => {
		const onStartRename = vi.fn();
		const session = makeSession();
		renderRow({ session, onStartRename });
		fireEvent.doubleClick(screen.getByRole("button"));
		expect(onStartRename).toHaveBeenCalledWith(session);
	});

	test("context menu fires onContextMenu with clientX/Y", () => {
		const onContextMenu = vi.fn();
		renderRow({ onContextMenu });
		fireEvent.contextMenu(screen.getByRole("button"), { clientX: 50, clientY: 80 });
		expect(onContextMenu).toHaveBeenCalledWith("s1", 50, 80);
	});

	test("Shift+F10 opens context menu anchored at row's bottom-left", () => {
		const onContextMenu = vi.fn();
		renderRow({ onContextMenu });
		const row = screen.getByRole("button");
		row.getBoundingClientRect = () =>
			({ left: 100, bottom: 200, top: 168, right: 300, width: 200, height: 32 }) as DOMRect;
		fireEvent.keyDown(row, { key: "F10", shiftKey: true });
		expect(onContextMenu).toHaveBeenCalledWith("s1", 108, 200);
	});

	test("ContextMenu key opens context menu (keyboard alternative)", () => {
		const onContextMenu = vi.fn();
		renderRow({ onContextMenu });
		const row = screen.getByRole("button");
		row.getBoundingClientRect = () =>
			({ left: 0, bottom: 32, top: 0, right: 200, width: 200, height: 32 }) as DOMRect;
		fireEvent.keyDown(row, { key: "ContextMenu" });
		expect(onContextMenu).toHaveBeenCalledWith("s1", 8, 32);
	});

	test("Shift+F10 is a no-op while renaming", () => {
		const onContextMenu = vi.fn();
		const rename = makeRename({ id: "s1", value: "x" });
		renderRow({ rename, onContextMenu });
		fireEvent.keyDown(screen.getByRole("button"), { key: "F10", shiftKey: true });
		expect(onContextMenu).not.toHaveBeenCalled();
	});

	test("hover swaps the background to hover when not selected", () => {
		renderRow();
		const row = screen.getByRole("button");
		fireEvent.mouseEnter(row);
		expect(row.style.background).toBe("var(--item-hover)");
		fireEvent.mouseLeave(row, { buttons: 0 });
		expect(row.style.background).toBe("none");
	});

	test("hover does not swap when selected", () => {
		renderRow({ isSelected: true });
		const row = screen.getByRole("button");
		const before = row.style.background;
		fireEvent.mouseEnter(row);
		expect(row.style.background).toBe(before);
	});
});

describe("SessionRow - rename mode", () => {
	test("renders RenameInput when rename.id matches", () => {
		const rename = makeRename({ id: "s1", value: "edited" });
		renderRow({ rename });
		expect(screen.getByLabelText("Session name")).toBeTruthy();
		// The plain text node should not be shown
		expect(screen.queryByText("My Session")).toBeNull();
	});

	test("clicking row while renaming does not call onSelect", () => {
		const onSelect = vi.fn();
		const rename = makeRename({ id: "s1", value: "edited" });
		renderRow({ rename, onSelect });
		fireEvent.click(screen.getByRole("button"));
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("Enter key while renaming does not call onSelect", () => {
		const onSelect = vi.fn();
		const rename = makeRename({ id: "s1", value: "edited" });
		renderRow({ rename, onSelect });
		fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("git branch and timeAgo hidden while renaming", () => {
		const rename = makeRename({ id: "s1", value: "edited" });
		renderRow({ rename, session: makeSession({ git_branch: "main" }) });
		expect(screen.queryByText("proj/main")).toBeNull();
	});

	test("Enter inside RenameInput triggers onCommitRename", () => {
		const onCommitRename = vi.fn();
		const rename = makeRename({ id: "s1", value: "edited" });
		renderRow({ rename, onCommitRename });
		const input = screen.getByLabelText("Session name");
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onCommitRename).toHaveBeenCalledWith("s1");
	});
});
