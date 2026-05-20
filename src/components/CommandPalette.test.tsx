import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { ClaudeSession, PaneGroup } from "../types";
import { CommandPalette } from "./CommandPalette";

function makeSession(overrides: Partial<ClaudeSession> = {}): ClaudeSession {
	return {
		pid: 1,
		session_id: "s1",
		cwd: "/Users/me/proj",
		project_name: "proj",
		started_at: 0,
		last_modified: 0,
		status: "active",
		display_name: "My Session",
		git_branch: "main",
		pending_rename: null,
		message_count: 0,
		...overrides,
	};
}

function setup(overrides: Partial<Parameters<typeof CommandPalette>[0]> = {}) {
	const props = {
		sessions: [] as ClaudeSession[],
		groups: [] as PaneGroup[],
		onSelect: vi.fn(),
		onClearEmptyGroups: vi.fn(),
		onDeleteAllGroups: vi.fn(),
		onOpenConversationSearch: vi.fn(),
		onClose: vi.fn(),
		...overrides,
	};
	render(<CommandPalette {...props} />);
	return props;
}

describe("CommandPalette", () => {
	test("renders dialog with tabs and search input", () => {
		setup();
		expect(screen.getByRole("dialog", { name: "Command palette" })).toBeDefined();
		expect(screen.getByRole("tab", { name: "ACTIONS" })).toBeDefined();
		expect(screen.getByRole("tab", { name: "SESSIONS" })).toBeDefined();
		expect(screen.getByLabelText("Search actions")).toBeDefined();
	});

	test("Actions tab shows Find in conversations always", () => {
		setup();
		expect(screen.getByText("Find in conversations")).toBeDefined();
	});

	test("Clear empty groups action shown when there is an empty group", () => {
		const empty: PaneGroup = { id: "g1", name: "G1", layout: "2x1", slots: [null, null] };
		setup({ groups: [empty] });
		expect(screen.getByText("Clear empty groups")).toBeDefined();
		expect(screen.getByText("Delete all groups")).toBeDefined();
	});

	test("Delete all groups not shown when no groups", () => {
		setup();
		expect(screen.queryByText("Delete all groups")).toBeNull();
	});

	test("clicking an action invokes it and closes", () => {
		const props = setup();
		fireEvent.click(screen.getByText("Find in conversations"));
		expect(props.onOpenConversationSearch).toHaveBeenCalled();
		expect(props.onClose).toHaveBeenCalled();
	});

	test("Clear empty groups action triggers callback + close", () => {
		const empty: PaneGroup = { id: "g1", name: "G1", layout: "2x1", slots: [null, null] };
		const props = setup({ groups: [empty] });
		fireEvent.click(screen.getByText("Clear empty groups"));
		expect(props.onClearEmptyGroups).toHaveBeenCalled();
		expect(props.onClose).toHaveBeenCalled();
	});

	test("Delete all groups action triggers callback + close", () => {
		const empty: PaneGroup = { id: "g1", name: "G1", layout: "2x1", slots: [null, null] };
		const props = setup({ groups: [empty] });
		fireEvent.click(screen.getByText("Delete all groups"));
		expect(props.onDeleteAllGroups).toHaveBeenCalled();
	});

	test("Tab key switches to Sessions tab", () => {
		setup({ sessions: [makeSession()] });
		const dialog = screen.getByRole("dialog");
		fireEvent.keyDown(dialog.firstChild as Element, { key: "Tab" });
		// After tab, the search aria-label should update.
		expect(screen.getByLabelText("Search sessions")).toBeDefined();
	});

	test("clicking SESSIONS tab switches", () => {
		setup({ sessions: [makeSession()] });
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		expect(screen.getByLabelText("Search sessions")).toBeDefined();
		expect(screen.getByText("My Session")).toBeDefined();
	});

	test("session click fires onSelect with session", () => {
		const s = makeSession();
		const props = setup({ sessions: [s] });
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		fireEvent.click(screen.getByText("My Session"));
		expect(props.onSelect).toHaveBeenCalledWith(s);
		expect(props.onClose).toHaveBeenCalled();
	});

	test("search filters actions", () => {
		setup();
		const input = screen.getByLabelText("Search actions") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "zzz-nope" } });
		expect(screen.getByText("No actions available.")).toBeDefined();
	});

	test("search filters sessions by name", () => {
		setup({
			sessions: [
				makeSession({ session_id: "a", display_name: "Alpha" }),
				makeSession({ session_id: "b", display_name: "Beta" }),
			],
		});
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		const input = screen.getByLabelText("Search sessions") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "alph" } });
		expect(screen.getByText("Alpha")).toBeDefined();
		expect(screen.queryByText("Beta")).toBeNull();
	});

	test("Escape key on search closes", () => {
		const props = setup();
		const input = screen.getByLabelText("Search actions") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "Escape" });
		expect(props.onClose).toHaveBeenCalled();
	});

	test("backdrop click closes", () => {
		const props = setup();
		fireEvent.click(screen.getByRole("dialog"));
		expect(props.onClose).toHaveBeenCalled();
	});

	test("Cmd+1 picks first action", () => {
		const props = setup();
		const dialog = screen.getByRole("dialog");
		fireEvent.keyDown(dialog.firstChild as Element, { key: "1", metaKey: true });
		expect(props.onOpenConversationSearch).toHaveBeenCalled();
	});

	test("Cmd+1 in sessions tab picks first session", () => {
		const s = makeSession();
		const props = setup({ sessions: [s] });
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		const dialog = screen.getByRole("dialog");
		fireEvent.keyDown(dialog.firstChild as Element, { key: "1", ctrlKey: true });
		expect(props.onSelect).toHaveBeenCalledWith(s);
	});

	test("empty sessions tab shows No sessions found", () => {
		setup();
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		expect(screen.getByText("No sessions found.")).toBeDefined();
	});

	test("offline session also shown in session list", () => {
		setup({ sessions: [makeSession({ status: "offline", display_name: "Offline One" })] });
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		expect(screen.getByText("Offline One")).toBeDefined();
	});

	test("session matches on cwd substring", () => {
		setup({
			sessions: [
				makeSession({ session_id: "a", display_name: "A", cwd: "/Users/me/aardvark" }),
				makeSession({ session_id: "b", display_name: "B", cwd: "/Users/me/beaver" }),
			],
		});
		fireEvent.click(screen.getByRole("tab", { name: "SESSIONS" }));
		const input = screen.getByLabelText("Search sessions") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "aardvark" } });
		expect(screen.getByText("A")).toBeDefined();
		expect(screen.queryByText("B")).toBeNull();
	});
});
