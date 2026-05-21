import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import type { ActivityState } from "../../hooks/usePtyActivity";
import type { RenameState } from "../../hooks/useRenameState";
import type { ClaudeSession, PaneGroup, PaneLayout } from "../../types";
import { GroupRow } from "./GroupRow";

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
		name: "Group 1",
		layout: "2x1",
		slots: [null, null],
		...overrides,
	};
}

function makeRename(overrides: Partial<RenameState> = {}): RenameState {
	const session = {
		id: null,
		value: "",
		inputRef: createRef<HTMLInputElement>(),
		start: vi.fn(),
		cancel: vi.fn(),
		setValue: vi.fn(),
	};
	const group = {
		id: null,
		value: "",
		inputRef: createRef<HTMLInputElement>(),
		start: vi.fn(),
		cancel: vi.fn(),
		setValue: vi.fn(),
	};
	return {
		session: overrides.session ?? session,
		group: overrides.group ?? group,
		anyOpen: overrides.anyOpen ?? false,
	};
}

interface Overrides {
	group?: PaneGroup;
	isActive?: boolean;
	isCollapsedGroup?: boolean;
	showLayoutPicker?: boolean;
	rename?: RenameState;
	sessions?: ClaudeSession[];
	selectedId?: string | null;
	activeGroupId?: string | null;
	activityMap?: Map<string, ActivityState>;
	unreadSessions?: Set<string>;
	enabledLayouts?: PaneLayout[];
	groupContextMenuOpen?: boolean;
	toggleCollapsed?: (key: string) => void;
	onActivateGroup?: (id: string) => void;
	onActivateGroupAtSlot?: (groupId: string, slotIdx: number) => void;
	onChangeLayout?: (id: string, layout: PaneLayout) => void;
	onDeleteGroup?: (id: string) => void;
	onHoverSlot?: (idx: number | null) => void;
	startRename?: (s: ClaudeSession) => void;
	commitRename?: (id: string) => void;
	commitRenameGroup?: (id: string) => void;
	setLayoutPickerGroupId?: (id: string | null) => void;
	openGroupContextMenu?: (id: string, x: number, y: number) => void;
	openSlotContextMenu?: (id: string, x: number, y: number) => void;
}

function renderRow(o: Overrides = {}) {
	const props = {
		group: o.group ?? makeGroup(),
		isActive: o.isActive ?? false,
		isCollapsedGroup: o.isCollapsedGroup ?? false,
		showLayoutPicker: o.showLayoutPicker ?? false,
		rename: o.rename ?? makeRename(),
		sessions: o.sessions ?? [],
		selectedId: o.selectedId ?? null,
		activeGroupId: o.activeGroupId ?? null,
		activityMap: o.activityMap ?? new Map<string, ActivityState>(),
		unreadSessions: o.unreadSessions ?? new Set<string>(),
		enabledLayouts: o.enabledLayouts ?? (["1x1", "2x1", "2x2"] as PaneLayout[]),
		groupContextMenuOpen: o.groupContextMenuOpen ?? false,
		sidebarWidth: 240,
		toggleCollapsed: o.toggleCollapsed ?? vi.fn(),
		onActivateGroup: o.onActivateGroup ?? vi.fn(),
		onActivateGroupAtSlot: o.onActivateGroupAtSlot ?? vi.fn(),
		onChangeLayout: o.onChangeLayout ?? vi.fn(),
		onDeleteGroup: o.onDeleteGroup ?? vi.fn(),
		onHoverSlot: o.onHoverSlot ?? vi.fn(),
		startRename: o.startRename ?? vi.fn(),
		commitRename: o.commitRename ?? vi.fn(),
		commitRenameGroup: o.commitRenameGroup ?? vi.fn(),
		setLayoutPickerGroupId: o.setLayoutPickerGroupId ?? vi.fn(),
		openGroupContextMenu: o.openGroupContextMenu ?? vi.fn(),
		openSlotContextMenu: o.openSlotContextMenu ?? vi.fn(),
	};
	render(<GroupRow {...props} />);
	return props;
}

describe("GroupRow - header rendering", () => {
	test("renders group name", () => {
		renderRow({ group: makeGroup({ name: "Hello" }) });
		expect(screen.getByText("Hello")).toBeTruthy();
	});

	test("layout button shows current layout label", () => {
		renderRow({ group: makeGroup({ layout: "2x2" }) });
		expect(screen.getByRole("button", { name: /Change layout/ }).textContent).toContain("2x2");
	});

	test("delete button has accessible label", () => {
		renderRow({ group: makeGroup({ name: "G" }) });
		expect(screen.getByRole("button", { name: "Delete group G" })).toBeTruthy();
	});

	test("collapse button uses 'Collapse' label when expanded", () => {
		renderRow({ isCollapsedGroup: false, group: makeGroup({ name: "G" }) });
		expect(screen.getByRole("button", { name: "Collapse group G" })).toBeTruthy();
	});

	test("collapse button uses 'Expand' label when collapsed", () => {
		renderRow({ isCollapsedGroup: true, group: makeGroup({ name: "G" }) });
		expect(screen.getByRole("button", { name: "Expand group G" })).toBeTruthy();
	});

	test("active group header exposes aria-current='true'", () => {
		renderRow({ isActive: true });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		expect(header.getAttribute("aria-current")).toBe("true");
	});

	test("inactive group header has no aria-current", () => {
		renderRow({ isActive: false });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		expect(header.getAttribute("aria-current")).toBeNull();
	});
});

describe("GroupRow - slot rendering", () => {
	test("renders one GroupSlot per layout slot when expanded", () => {
		renderRow({
			group: makeGroup({ slots: [null, null, null, null], layout: "2x2" }),
		});
		// 4 slot buttons + 1 header + 1 collapse + 1 layout + 1 delete = 8 buttons
		const buttons = screen.getAllByRole("button");
		const emptyLabels = screen.getAllByText("empty");
		expect(emptyLabels.length).toBe(4);
		expect(buttons.length).toBeGreaterThanOrEqual(4);
	});

	test("collapsed group does not render slots", () => {
		renderRow({
			isCollapsedGroup: true,
			group: makeGroup({ slots: [null, null] }),
		});
		expect(screen.queryByText("empty")).toBeNull();
	});

	test("populated slot shows session display name", () => {
		const sess = makeSession({ session_id: "abc", display_name: "Bound" });
		renderRow({
			group: makeGroup({ slots: ["abc", null] }),
			sessions: [sess],
		});
		expect(screen.getByText("Bound")).toBeTruthy();
	});

	test("slot referencing missing session falls back to empty", () => {
		renderRow({
			group: makeGroup({ slots: ["ghost", null] }),
			sessions: [],
		});
		expect(screen.getAllByText("empty").length).toBe(2);
	});
});

describe("GroupRow - header interactions", () => {
	test("click on header fires onActivateGroup", () => {
		const onActivateGroup = vi.fn();
		renderRow({ onActivateGroup, group: makeGroup({ id: "gx" }) });
		// header is the role=button with data-drag=group
		const headers = screen.getAllByRole("button");
		const header = headers.find((b) => b.getAttribute("data-drag") === "group");
		expect(header).toBeTruthy();
		fireEvent.click(header as HTMLElement);
		expect(onActivateGroup).toHaveBeenCalledWith("gx");
	});

	test("Enter on header fires onActivateGroup", () => {
		const onActivateGroup = vi.fn();
		renderRow({ onActivateGroup, group: makeGroup({ id: "gx" }) });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		fireEvent.keyDown(header, { key: "Enter" });
		expect(onActivateGroup).toHaveBeenCalledWith("gx");
	});

	test("click does not fire onActivateGroup while group rename open", () => {
		const onActivateGroup = vi.fn();
		const rename = makeRename({
			group: {
				id: "g1",
				value: "renaming",
				inputRef: createRef<HTMLInputElement>(),
				start: vi.fn(),
				cancel: vi.fn(),
				setValue: vi.fn(),
			},
			anyOpen: true,
		});
		renderRow({ onActivateGroup, rename, group: makeGroup({ id: "g1" }) });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		fireEvent.click(header);
		expect(onActivateGroup).not.toHaveBeenCalled();
	});

	test("click does not fire onActivateGroup when groupContextMenuOpen", () => {
		const onActivateGroup = vi.fn();
		renderRow({ onActivateGroup, groupContextMenuOpen: true });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		fireEvent.click(header);
		expect(onActivateGroup).not.toHaveBeenCalled();
	});

	test("double click on header starts group rename", () => {
		const startGroup = vi.fn();
		const rename = makeRename({
			group: {
				id: null,
				value: "",
				inputRef: createRef<HTMLInputElement>(),
				start: startGroup,
				cancel: vi.fn(),
				setValue: vi.fn(),
			},
		});
		const group = makeGroup({ id: "g1" });
		renderRow({ rename, group });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		fireEvent.doubleClick(header);
		expect(startGroup).toHaveBeenCalledWith(group);
	});

	test("context menu on header fires openGroupContextMenu", () => {
		const openGroupContextMenu = vi.fn();
		renderRow({ openGroupContextMenu, group: makeGroup({ id: "gz" }) });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		fireEvent.contextMenu(header, { clientX: 10, clientY: 20 });
		expect(openGroupContextMenu).toHaveBeenCalledWith("gz", 10, 20);
	});

	test("collapse button click fires toggleCollapsed with group id", () => {
		const toggleCollapsed = vi.fn();
		renderRow({ toggleCollapsed, group: makeGroup({ id: "gid", name: "G" }) });
		fireEvent.click(screen.getByRole("button", { name: "Collapse group G" }));
		expect(toggleCollapsed).toHaveBeenCalledWith("gid");
	});

	test("delete button click fires onDeleteGroup with group id", () => {
		const onDeleteGroup = vi.fn();
		renderRow({ onDeleteGroup, group: makeGroup({ id: "gid", name: "G" }) });
		fireEvent.click(screen.getByRole("button", { name: "Delete group G" }));
		expect(onDeleteGroup).toHaveBeenCalledWith("gid");
	});

	test("delete button hover toggles opacity and color", () => {
		renderRow({ group: makeGroup({ name: "G" }) });
		const btn = screen.getByRole("button", { name: "Delete group G" }) as HTMLButtonElement;
		fireEvent.mouseEnter(btn);
		expect(btn.style.opacity).toBe("1");
		expect(btn.style.color).toBe("var(--danger)");
		fireEvent.mouseLeave(btn);
		expect(btn.style.opacity).toBe("0");
	});

	test("delete button reveals on keyboard focus (WCAG 2.4.7)", () => {
		renderRow({ group: makeGroup({ name: "G" }) });
		const btn = screen.getByRole("button", { name: "Delete group G" }) as HTMLButtonElement;
		fireEvent.focus(btn);
		expect(btn.style.opacity).toBe("1");
		expect(btn.style.color).toBe("var(--danger)");
		fireEvent.blur(btn);
		expect(btn.style.opacity).toBe("0");
	});

	test("Shift+F10 on header fires openGroupContextMenu anchored at header bottom-left", () => {
		const openGroupContextMenu = vi.fn();
		renderRow({ openGroupContextMenu, group: makeGroup({ id: "gz", name: "G" }) });
		const header = screen
			.getAllByRole("button")
			.find((b) => b.getAttribute("data-drag") === "group") as HTMLElement;
		header.getBoundingClientRect = () =>
			({ left: 0, bottom: 32, top: 0, right: 200, width: 200, height: 32 }) as DOMRect;
		fireEvent.keyDown(header, { key: "F10", shiftKey: true });
		expect(openGroupContextMenu).toHaveBeenCalledWith("gz", 8, 32);
	});
});

describe("GroupRow - layout picker", () => {
	test("clicking layout button calls setLayoutPickerGroupId with this group's id", () => {
		const setLayoutPickerGroupId = vi.fn();
		renderRow({ setLayoutPickerGroupId, group: makeGroup({ id: "gid", name: "G" }) });
		fireEvent.click(screen.getByRole("button", { name: "Change layout for G" }));
		expect(setLayoutPickerGroupId).toHaveBeenCalledWith("gid");
	});

	test("clicking layout button when picker is already open closes it (null)", () => {
		const setLayoutPickerGroupId = vi.fn();
		renderRow({
			setLayoutPickerGroupId,
			showLayoutPicker: true,
			group: makeGroup({ id: "gid", name: "G" }),
		});
		fireEvent.click(screen.getByRole("button", { name: "Change layout for G" }));
		expect(setLayoutPickerGroupId).toHaveBeenCalledWith(null);
	});

	test("layout picker dropdown shows enabled layouts when open", () => {
		renderRow({
			showLayoutPicker: true,
			enabledLayouts: ["1x1", "2x1", "2x2"],
		});
		expect(screen.getByText("1x1")).toBeTruthy();
		// "2x1" is also the current group layout (in button text); both appear
		expect(screen.getAllByText("2x1").length).toBeGreaterThan(0);
		expect(screen.getByText("2x2")).toBeTruthy();
	});

	test("layout picker is not rendered when showLayoutPicker=false", () => {
		renderRow({
			showLayoutPicker: false,
			enabledLayouts: ["1x1", "2x1", "2x2"],
		});
		// "1x1" should not appear at all (only current layout text 2x1 in trigger)
		expect(screen.queryByText("1x1")).toBeNull();
	});

	test("clicking a layout chip fires onChangeLayout and closes picker", () => {
		const onChangeLayout = vi.fn();
		const setLayoutPickerGroupId = vi.fn();
		renderRow({
			onChangeLayout,
			setLayoutPickerGroupId,
			showLayoutPicker: true,
			enabledLayouts: ["1x1", "2x1", "2x2"],
			group: makeGroup({ id: "gid", layout: "2x1" }),
		});
		fireEvent.click(screen.getByText("2x2").closest("button") as HTMLElement);
		expect(onChangeLayout).toHaveBeenCalledWith("gid", "2x2");
		expect(setLayoutPickerGroupId).toHaveBeenCalledWith(null);
	});

	test("layout too small for current occupancy is disabled (aria-pressed false, disabled)", () => {
		renderRow({
			showLayoutPicker: true,
			enabledLayouts: ["1x1", "2x1"],
			group: makeGroup({
				id: "gid",
				layout: "2x1",
				slots: ["a", "b"],
			}),
			sessions: [makeSession({ session_id: "a" }), makeSession({ session_id: "b" })],
		});
		const oneByOne = screen.getByText("1x1").closest("button") as HTMLButtonElement;
		expect(oneByOne.disabled).toBe(true);
	});
});

describe("GroupRow - group rename mode", () => {
	test("renders RenameInput for group when rename.group.id matches", () => {
		const rename = makeRename({
			group: {
				id: "g1",
				value: "edited",
				inputRef: createRef<HTMLInputElement>(),
				start: vi.fn(),
				cancel: vi.fn(),
				setValue: vi.fn(),
			},
			anyOpen: true,
		});
		renderRow({ rename, group: makeGroup({ id: "g1", name: "Original" }) });
		expect(screen.getByLabelText("Group name")).toBeTruthy();
		expect(screen.queryByText("Original")).toBeNull();
	});

	test("Enter inside group rename input commits with group id", () => {
		const commitRenameGroup = vi.fn();
		const rename = makeRename({
			group: {
				id: "g1",
				value: "edited",
				inputRef: createRef<HTMLInputElement>(),
				start: vi.fn(),
				cancel: vi.fn(),
				setValue: vi.fn(),
			},
			anyOpen: true,
		});
		renderRow({ rename, commitRenameGroup, group: makeGroup({ id: "g1" }) });
		fireEvent.keyDown(screen.getByLabelText("Group name"), { key: "Enter" });
		expect(commitRenameGroup).toHaveBeenCalledWith("g1");
	});
});
