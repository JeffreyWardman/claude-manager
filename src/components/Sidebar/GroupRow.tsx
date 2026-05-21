import { useLayoutEffect, useRef, useState } from "react";
import { SLOT_COUNTS } from "../../groupOps";
import type { ActivityState } from "../../hooks/usePtyActivity";
import type { RenameState } from "../../hooks/useRenameState";
import type { ClaudeSession, PaneGroup, PaneLayout } from "../../types";
import { ChipButton } from "../ChipButton";
import { LayoutIcon } from "../LayoutIcon";
import { CollapseChevron } from "./CollapseChevron";
import { GroupSlot } from "./GroupSlot";
import { RenameInput } from "./RenameInput";
import { iconBtn, mutedHoverHandlers, popoverPanelStyle } from "./styles";

/**
 * Inset from each sidebar edge that the layout picker popup respects on both
 * sides. Matches the session row's content inset (4px margin + 12px padding =
 * 16px), so the popup's edges align with the StatusDot on the left and the
 * `timeAgo` text on the right.
 */
const LAYOUT_PICKER_SIDEBAR_INSET = 16;

interface Props {
	group: PaneGroup;
	isActive: boolean;
	isCollapsedGroup: boolean;
	showLayoutPicker: boolean;
	rename: RenameState;
	sessions: ClaudeSession[];
	selectedId: string | null;
	activeGroupId: string | null;
	activityMap: Map<string, ActivityState>;
	unreadSessions: Set<string>;
	enabledLayouts: PaneLayout[];
	groupContextMenuOpen: boolean;
	/** Current sidebar width in CSS px. Forwarded to `LayoutPickerDropdown`
	 *  so it can size itself against the sidebar instead of probing the DOM. */
	sidebarWidth: number;

	toggleCollapsed: (key: string) => void;
	onActivateGroup: (id: string) => void;
	onActivateGroupAtSlot: (groupId: string, slotIdx: number) => void;
	onChangeLayout: (id: string, layout: PaneLayout) => void;
	onDeleteGroup: (id: string) => void;
	onHoverSlot: (idx: number | null) => void;
	startRename: (session: ClaudeSession) => void;
	commitRename: (sessionId: string) => void;
	commitRenameGroup: (groupId: string) => void;
	setLayoutPickerGroupId: (id: string | null) => void;
	openGroupContextMenu: (groupId: string, x: number, y: number) => void;
	openSlotContextMenu: (sessionId: string, x: number, y: number) => void;
}

/** A single pane group in the sidebar: header (+collapse, rename, layout picker, delete) and slots. */
export function GroupRow(props: Props) {
	const {
		group,
		isActive,
		isCollapsedGroup,
		showLayoutPicker,
		rename,
		sessions,
		selectedId,
		activeGroupId,
		activityMap,
		unreadSessions,
		enabledLayouts,
		groupContextMenuOpen,
		sidebarWidth,
		toggleCollapsed,
		onActivateGroup,
		onActivateGroupAtSlot,
		onChangeLayout,
		onDeleteGroup,
		onHoverSlot,
		startRename,
		commitRename,
		commitRenameGroup,
		setLayoutPickerGroupId,
		openGroupContextMenu,
		openSlotContextMenu,
	} = props;
	const isRenamingGroup = rename.group.id === group.id;

	return (
		<div style={{ marginBottom: 2 }}>
			{/* Group header */}
			<div
				role="button"
				tabIndex={0}
				aria-current={isActive ? "true" : undefined}
				data-drop="group-header"
				data-group-id={group.id}
				data-drag="group"
				data-drag-id={group.id}
				data-drag-label={group.name}
				style={{
					display: "flex",
					alignItems: "center",
					height: 32,
					borderRadius: 6,
					background: isActive ? "var(--item-selected)" : "none",
					border: "1px solid transparent",
					padding: "0 8px",
					cursor: "pointer",
					gap: 4,
					userSelect: "none",
					WebkitUserSelect: "none",
				}}
				onClick={() => {
					if (!isRenamingGroup && !groupContextMenuOpen) {
						onActivateGroup(group.id);
					}
				}}
				onKeyDown={(e) => {
					if ((e.key === "Enter" || e.key === " ") && !isRenamingGroup && !groupContextMenuOpen) {
						e.preventDefault();
						onActivateGroup(group.id);
					} else if (
						!isRenamingGroup &&
						((e.shiftKey && e.key === "F10") || e.key === "ContextMenu")
					) {
						e.preventDefault();
						const rect = e.currentTarget.getBoundingClientRect();
						openGroupContextMenu(group.id, rect.left + 8, rect.bottom);
					}
				}}
				onMouseEnter={(e) => {
					if (!isActive) {
						e.currentTarget.style.background = "var(--item-hover)";
					}
				}}
				onMouseLeave={(e) => {
					if (!isActive) {
						e.currentTarget.style.background = "none";
					}
				}}
				onDoubleClick={() => rename.group.start(group)}
				onContextMenu={(e) => {
					e.preventDefault();
					e.stopPropagation();
					openGroupContextMenu(group.id, e.clientX, e.clientY);
				}}
			>
				<button
					type="button"
					aria-label={`${isCollapsedGroup ? "Expand" : "Collapse"} group ${group.name}`}
					aria-expanded={!isCollapsedGroup}
					onClick={(e) => {
						e.stopPropagation();
						toggleCollapsed(group.id);
					}}
					style={{
						background: "none",
						border: "none",
						cursor: "pointer",
						padding: "4px",
						minHeight: 24,
						minWidth: 24,
						color: "var(--text-very-muted)",
						fontSize: 10,
						lineHeight: 1,
						flexShrink: 0,
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					<CollapseChevron collapsed={isCollapsedGroup} />
				</button>

				{isRenamingGroup ? (
					<RenameInput
						value={rename.group.value}
						inputRef={rename.group.inputRef}
						ariaLabel="Group name"
						fontSize={12}
						onChange={rename.group.setValue}
						onCommit={() => commitRenameGroup(group.id)}
						onCancel={rename.group.cancel}
					/>
				) : (
					<span
						style={{
							flex: 1,
							fontSize: 12,
							fontWeight: isActive ? 500 : 400,
							color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}
					>
						{group.name}
					</span>
				)}

				{/* Layout picker button */}
				<div style={{ position: "relative", flexShrink: 0 }}>
					<button
						type="button"
						onClick={(e) => {
							e.stopPropagation();
							setLayoutPickerGroupId(showLayoutPicker ? null : group.id);
						}}
						aria-label={`Change layout for ${group.name}`}
						aria-haspopup="menu"
						aria-expanded={showLayoutPicker}
						title="Change layout"
						style={{
							...iconBtn,
							fontSize: 10,
							fontWeight: 600,
							letterSpacing: "0.04em",
							color: "var(--text-muted)",
							padding: "2px 4px",
							border: "1px solid var(--border)",
							borderRadius: 4,
						}}
						{...mutedHoverHandlers}
					>
						{group.layout}
					</button>
					{showLayoutPicker && (
						<LayoutPickerDropdown
							group={group}
							enabledLayouts={enabledLayouts}
							onChangeLayout={onChangeLayout}
							onClose={() => setLayoutPickerGroupId(null)}
							sidebarWidth={sidebarWidth}
						/>
					)}
				</div>

				{/* Delete group: hidden by default, revealed on row hover OR on
				    keyboard focus of the button itself (WCAG 2.4.7 — focus
				    must be visible even when the surrounding row isn't
				    hovered). */}
				<button
					type="button"
					onClick={(e) => {
						e.stopPropagation();
						onDeleteGroup(group.id);
					}}
					aria-label={`Delete group ${group.name}`}
					title="Remove group"
					className="group-row-delete-btn"
					style={{
						...iconBtn,
						fontSize: 13,
						flexShrink: 0,
						color: "var(--text-very-muted)",
						opacity: 0,
					}}
					onMouseEnter={(e) => {
						e.currentTarget.style.opacity = "1";
						e.currentTarget.style.color = "var(--danger)";
					}}
					onMouseLeave={(e) => {
						e.currentTarget.style.opacity = "0";
						e.currentTarget.style.color = "var(--text-very-muted)";
					}}
					onFocus={(e) => {
						e.currentTarget.style.opacity = "1";
						e.currentTarget.style.color = "var(--danger)";
					}}
					onBlur={(e) => {
						e.currentTarget.style.opacity = "0";
						e.currentTarget.style.color = "var(--text-very-muted)";
					}}
				>
					×
				</button>
			</div>

			{/* Group slots */}
			{!isCollapsedGroup && (
				<div style={{ paddingLeft: 16, paddingTop: 2 }}>
					{group.slots.map((sessionId, slotIdx) => {
						const session = sessionId
							? (sessions.find((s) => s.session_id === sessionId) ?? null)
							: null;
						return (
							<GroupSlot
								key={slotIdx}
								groupId={group.id}
								slotIdx={slotIdx}
								session={session}
								isActiveGroup={group.id === activeGroupId}
								isSlotSelected={sessionId !== null && sessionId === selectedId}
								rename={rename.session}
								activityMap={activityMap}
								unreadSessions={unreadSessions}
								onActivate={onActivateGroupAtSlot}
								onHoverSlot={onHoverSlot}
								onStartRename={startRename}
								onContextMenu={openSlotContextMenu}
								onCommitRename={commitRename}
							/>
						);
					})}
				</div>
			)}
		</div>
	);
}

interface LayoutPickerProps {
	group: PaneGroup;
	enabledLayouts: PaneLayout[];
	onChangeLayout: (id: string, layout: PaneLayout) => void;
	onClose: () => void;
	sidebarWidth: number;
}

function LayoutPickerDropdown({
	group,
	enabledLayouts,
	onChangeLayout,
	onClose,
	sidebarWidth,
}: LayoutPickerProps) {
	const occupied = group.slots.filter(Boolean).length;
	const dropdownRef = useRef<HTMLDivElement>(null);
	const [rightOffset, setRightOffset] = useState<number>(0);

	// Position + size the popup so its edges align with the session row's
	// content edges (StatusDot left ↔ timeAgo right). Session rows use
	// `margin: 0 4px` + `padding: 0 12px` → 16px inset on each side, which
	// matches `LAYOUT_PICKER_SIDEBAR_INSET`. The popup's natural anchor
	// (`right: 0` of the layout-button wrapper) would put the right edge well
	// inside that line, so shift it outward via a negative `right` value.
	// `sidebarWidth` is forwarded from `Sidebar`, so sidebar resizes
	// re-render this component automatically — no DOM traversal or window
	// resize listener needed.
	useLayoutEffect(() => {
		const node = dropdownRef.current;
		const parent = node?.parentElement;
		if (!node || !parent) {
			return;
		}
		const parentRect = parent.getBoundingClientRect();
		// Sidebar always starts at viewport-left=0, so `sidebar.right` in
		// viewport coords equals `sidebarWidth`. Target is the popup's
		// right edge in viewport coords:
		const target = sidebarWidth - LAYOUT_PICKER_SIDEBAR_INSET;
		// CSS `right: X` means element.right = parent.right - X. To place
		// the popup's right edge at `target`, set X = parent.right - target.
		// This is typically negative (popup extends past its parent's right).
		setRightOffset(parentRect.right - target);
	}, [sidebarWidth]);

	const maxWidth = Math.max(0, sidebarWidth - LAYOUT_PICKER_SIDEBAR_INSET * 2);

	// `role="group"` rather than `role="menu"`: children are toggle-style
	// `<button aria-pressed>` chips, not `menuitem`-shaped items.
	return (
		<div
			ref={dropdownRef}
			role="group"
			aria-label="Choose layout"
			className="thin-h-scroll"
			onMouseDown={(e) => e.stopPropagation()}
			style={{
				...popoverPanelStyle,
				position: "absolute",
				top: "calc(100% + 4px)",
				right: rightOffset,
				zIndex: 100,
				padding: "4px",
				display: "flex",
				gap: 4,
				maxWidth,
				overflowX: "auto",
			}}
		>
			{enabledLayouts.map((l) => {
				const tooSmall = SLOT_COUNTS[l] < occupied;
				const isActiveLayout = l === group.layout;
				return (
					<ChipButton
						key={l}
						active={isActiveLayout}
						disabled={tooSmall}
						onClick={() => {
							onChangeLayout(group.id, l);
							onClose();
						}}
						title={
							tooSmall ? `${l} — not enough slots (${SLOT_COUNTS[l]} < ${occupied} sessions)` : l
						}
						style={{
							padding: "4px 6px",
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
							gap: 4,
							// Without this, chips squash to fit instead of triggering
							// `overflowX: auto` on the popup parent.
							flexShrink: 0,
						}}
					>
						<LayoutIcon layout={l} />
						<span style={{ fontSize: 10, letterSpacing: "0.02em", fontWeight: 600 }}>{l}</span>
					</ChipButton>
				);
			})}
		</div>
	);
}
