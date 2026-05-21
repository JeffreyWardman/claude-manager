import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { ActivityState } from "../hooks/usePtyActivity";
import type { ClaudeSession, PaneGroup } from "../types";
import { GridLayout } from "./GridLayout";

vi.mock("./MainPane", () => ({
	MainPane: (props: { session: { session_id: string } | null; gridSlotIdx?: number }) => (
		<div data-testid={`main-${props.session?.session_id ?? "empty"}-${props.gridSlotIdx ?? "x"}`} />
	),
}));

function makeSession(over: Partial<ClaudeSession> = {}): ClaudeSession {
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
		...over,
	};
}

function makeGroup(over: Partial<PaneGroup> = {}): PaneGroup {
	return {
		id: "g1",
		name: "G1",
		layout: "2x2",
		slots: ["a", "b", null, "d"],
		...over,
	};
}

function defaultProps() {
	return {
		group: makeGroup(),
		sessions: [
			makeSession({ session_id: "a" }),
			makeSession({ session_id: "b" }),
			makeSession({ session_id: "d" }),
		],
		focusedIdx: 0,
		hoveredIdx: null,
		onFocus: vi.fn(),
		onRemoveFromSlot: vi.fn(),
		dndActive: false,
		activityMap: new Map<string, ActivityState>(),
		unreadSessions: new Set<string>(),
		onUpdateGroup: vi.fn(),
	};
}

describe("GridLayout - empty state", () => {
	test("group=null renders 'No group selected' placeholder", () => {
		render(<GridLayout {...defaultProps()} group={null} />);
		expect(screen.getByText("No group selected")).toBeTruthy();
	});

	test("empty placeholder hints to create a group", () => {
		render(<GridLayout {...defaultProps()} group={null} />);
		expect(screen.getByText("Create a group in the sidebar")).toBeTruthy();
	});
});

describe("GridLayout - rendering panes", () => {
	test("renders one MainPane per filled slot", () => {
		render(<GridLayout {...defaultProps()} />);
		expect(screen.getByTestId("main-a-0")).toBeTruthy();
		expect(screen.getByTestId("main-b-1")).toBeTruthy();
		expect(screen.getByTestId("main-d-3")).toBeTruthy();
	});

	test("renders empty-slot placeholder for null slots", () => {
		render(<GridLayout {...defaultProps()} />);
		const empty = screen.getByLabelText("Empty pane slot 3");
		expect(empty).toBeTruthy();
		expect(screen.getByText("Drop session here")).toBeTruthy();
	});

	test("1x1 group does not pass gridSlotIdx (single-pane mode)", () => {
		render(<GridLayout {...defaultProps()} group={makeGroup({ layout: "1x1", slots: ["a"] })} />);
		expect(screen.getByTestId("main-a-x")).toBeTruthy();
	});

	test("computing border div is rendered for computing sessions", () => {
		const activity = new Map<string, ActivityState>([["a", "computing"]]);
		const { container } = render(<GridLayout {...defaultProps()} activityMap={activity} />);
		expect(container.querySelector(".computing-border")).toBeTruthy();
	});

	test("dndActive=true renders transparent overlay on each filled pane", () => {
		const { container } = render(<GridLayout {...defaultProps()} dndActive={true} />);
		const overlays = container.querySelectorAll('[data-drop="grid-slot"]');
		// 3 filled overlays + 1 empty-slot drop target.
		expect(overlays.length).toBeGreaterThanOrEqual(4);
	});

	test("focused pane has bordered overlay", () => {
		const { container } = render(<GridLayout {...defaultProps()} focusedIdx={0} />);
		// At least one border div with var(--accent) and opacity:1 (focused)
		const borders = Array.from(container.querySelectorAll("div")).filter((d) =>
			(d as HTMLElement).style.border?.includes("var(--accent)"),
		);
		expect(borders.length).toBeGreaterThan(0);
	});

	test("hovered empty slot has highlighted border", () => {
		const { container } = render(<GridLayout {...defaultProps()} hoveredIdx={2} />);
		const empty = screen.getByLabelText("Empty pane slot 3");
		const innerBorder = empty.querySelector("div");
		expect(innerBorder).toBeTruthy();
		expect(container).toBeTruthy();
	});
});

describe("GridLayout - interactions", () => {
	test("clicking empty slot fires onFocus", () => {
		const onFocus = vi.fn();
		render(<GridLayout {...defaultProps()} onFocus={onFocus} />);
		fireEvent.mouseDown(screen.getByLabelText("Empty pane slot 3"));
		expect(onFocus).toHaveBeenCalledWith(2);
	});

	test("Enter/Space on empty slot fires onFocus", () => {
		const onFocus = vi.fn();
		render(<GridLayout {...defaultProps()} onFocus={onFocus} />);
		const empty = screen.getByLabelText("Empty pane slot 3");
		fireEvent.keyDown(empty, { key: "Enter" });
		fireEvent.keyDown(empty, { key: " " });
		expect(onFocus).toHaveBeenCalledTimes(2);
	});

	test("other keys on empty slot do not fire onFocus", () => {
		const onFocus = vi.fn();
		render(<GridLayout {...defaultProps()} onFocus={onFocus} />);
		fireEvent.keyDown(screen.getByLabelText("Empty pane slot 3"), { key: "x" });
		expect(onFocus).not.toHaveBeenCalled();
	});

	test("clicking filled pane fires onFocus", () => {
		const onFocus = vi.fn();
		const { container } = render(<GridLayout {...defaultProps()} onFocus={onFocus} />);
		const groups = container.querySelectorAll('[role="group"]');
		fireEvent.mouseDown(groups[0]);
		expect(onFocus).toHaveBeenCalledWith(0);
	});
});

describe("GridLayout - dividers", () => {
	test("2x2 layout renders both column and row separators", () => {
		render(<GridLayout {...defaultProps()} />);
		const seps = screen.getAllByRole("separator");
		const hasCol = seps.some((s) => s.getAttribute("aria-orientation") === "vertical");
		const hasRow = seps.some((s) => s.getAttribute("aria-orientation") === "horizontal");
		expect(hasCol).toBe(true);
		expect(hasRow).toBe(true);
	});

	test("dividers omitted when onUpdateGroup is not provided", () => {
		render(<GridLayout {...defaultProps()} onUpdateGroup={undefined} />);
		expect(screen.queryAllByRole("separator")).toEqual([]);
	});

	test("mousedown on column divider calls onUpdateGroup on release", () => {
		const onUpdateGroup = vi.fn();
		const { container } = render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		// jsdom returns zero rect by default; stub a real one on the grid section.
		const section = container.querySelector("section");
		section!.getBoundingClientRect = () =>
			({ width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 }) as DOMRect;
		const colSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "vertical");
		fireEvent.mouseDown(colSep!, { clientX: 100, clientY: 0 });
		window.dispatchEvent(new MouseEvent("mousemove", { clientX: 200, clientY: 0, bubbles: true }));
		window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
		expect(onUpdateGroup).toHaveBeenCalled();
	});

	test("double-click column divider resets to equal ratios", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const colSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "vertical");
		fireEvent.doubleClick(colSep!);
		expect(onUpdateGroup).toHaveBeenCalled();
		const updater = onUpdateGroup.mock.calls[0][1];
		const next = updater({ id: "g1", name: "", layout: "2x2", slots: [], colRatios: [3, 1] });
		expect(next.colRatios).toEqual([1, 1]);
	});

	test("double-click row divider resets row ratios", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const rowSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "horizontal");
		fireEvent.doubleClick(rowSep!);
		const updater = onUpdateGroup.mock.calls[0][1];
		const next = updater({ id: "g1", name: "", layout: "2x2", slots: [], rowRatios: [3, 1] });
		expect(next.rowRatios).toEqual([1, 1]);
	});

	test("separator is keyboard-focusable (tabIndex=0)", () => {
		render(<GridLayout {...defaultProps()} />);
		const seps = screen.getAllByRole("separator");
		for (const s of seps) {
			expect(s.getAttribute("tabIndex")).toBe("0");
		}
	});

	test("ArrowRight on column separator nudges ratios via onUpdateGroup", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const colSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "vertical");
		fireEvent.keyDown(colSep!, { key: "ArrowRight" });
		expect(onUpdateGroup).toHaveBeenCalled();
		const updater = onUpdateGroup.mock.calls[0][1];
		const next = updater({
			id: "g1",
			name: "",
			layout: "2x2",
			slots: [],
			colRatios: [1, 1],
		});
		// 0.05 * 2 = 0.1 nudge: first ratio grows, second shrinks.
		expect(next.colRatios[0]).toBeGreaterThan(1);
		expect(next.colRatios[1]).toBeLessThan(1);
	});

	test("ArrowLeft on column separator nudges in the opposite direction", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const colSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "vertical");
		fireEvent.keyDown(colSep!, { key: "ArrowLeft" });
		const updater = onUpdateGroup.mock.calls[0][1];
		const next = updater({
			id: "g1",
			name: "",
			layout: "2x2",
			slots: [],
			colRatios: [1, 1],
		});
		expect(next.colRatios[0]).toBeLessThan(1);
		expect(next.colRatios[1]).toBeGreaterThan(1);
	});

	test("ArrowDown / ArrowUp on row separator nudges rowRatios", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const rowSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "horizontal");
		fireEvent.keyDown(rowSep!, { key: "ArrowDown" });
		expect(onUpdateGroup).toHaveBeenCalled();
		const updater = onUpdateGroup.mock.calls[0][1];
		const next = updater({
			id: "g1",
			name: "",
			layout: "2x2",
			slots: [],
			rowRatios: [1, 1],
		});
		expect(next.rowRatios[0]).toBeGreaterThan(1);
	});

	test("Home on separator resets the axis", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const colSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "vertical");
		fireEvent.keyDown(colSep!, { key: "Home" });
		const updater = onUpdateGroup.mock.calls[0][1];
		const next = updater({
			id: "g1",
			name: "",
			layout: "2x2",
			slots: [],
			colRatios: [3, 1],
		});
		expect(next.colRatios).toEqual([1, 1]);
	});

	test("other keys on separator do nothing", () => {
		const onUpdateGroup = vi.fn();
		render(<GridLayout {...defaultProps()} onUpdateGroup={onUpdateGroup} />);
		const colSep = screen
			.getAllByRole("separator")
			.find((s) => s.getAttribute("aria-orientation") === "vertical");
		fireEvent.keyDown(colSep!, { key: "x" });
		expect(onUpdateGroup).not.toHaveBeenCalled();
	});
});

describe("GridLayout - lastKnown cache", () => {
	test("session removed from current list still renders from cache", () => {
		const props = defaultProps();
		const { rerender } = render(<GridLayout {...props} />);
		// Mounted with all three sessions present.
		// Re-render with session 'b' missing from current sessions list.
		rerender(
			<GridLayout
				{...props}
				sessions={[makeSession({ session_id: "a" }), makeSession({ session_id: "d" })]}
			/>,
		);
		// b should still render via cache (lastKnown.current.get).
		expect(screen.getByTestId("main-b-1")).toBeTruthy();
	});

	test("group=null clears cache (no MainPanes rendered for prior session)", () => {
		const props = defaultProps();
		const { rerender } = render(<GridLayout {...props} />);
		rerender(<GridLayout {...props} group={null} />);
		expect(screen.queryByTestId(/^main-/)).toBeNull();
	});
});

describe("GridLayout - normalizeRatios", () => {
	test("malformed colRatios fall back to equal ratios", () => {
		render(<GridLayout {...defaultProps()} group={makeGroup({ colRatios: [0, -1] })} />);
		const section = screen.getByLabelText(/Pane grid/);
		expect(section.style.gridTemplateColumns).toContain("1fr");
	});

	test("missing-length colRatios fall back to equal ratios", () => {
		render(<GridLayout {...defaultProps()} group={makeGroup({ layout: "2x2", colRatios: [1] })} />);
		const section = screen.getByLabelText(/Pane grid/);
		// Should still parse — fallback ratios produce two minmax tokens.
		expect(section.style.gridTemplateColumns.match(/minmax/g)?.length).toBe(2);
	});

	test("valid colRatios are passed through", () => {
		render(<GridLayout {...defaultProps()} group={makeGroup({ colRatios: [2, 3] })} />);
		const section = screen.getByLabelText(/Pane grid/);
		expect(section.style.gridTemplateColumns).toContain("2fr");
		expect(section.style.gridTemplateColumns).toContain("3fr");
	});
});
