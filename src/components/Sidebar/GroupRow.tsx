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
						color: "var(--text-very-muted)",
						fontSize: 10,
						lineHeight: 1,
						flexShrink: 0,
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
						/>
					)}
				</div>

				{/* Delete group */}
				<button
					type="button"
					onClick={(e) => {
						e.stopPropagation();
						onDeleteGroup(group.id);
					}}
					aria-label={`Delete group ${group.name}`}
					title="Remove group"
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
}

function LayoutPickerDropdown({
	group,
	enabledLayouts,
	onChangeLayout,
	onClose,
}: LayoutPickerProps) {
	const occupied = group.slots.filter(Boolean).length;
	return (
		<div
			role="menu"
			onMouseDown={(e) => e.stopPropagation()}
			style={{
				...popoverPanelStyle,
				position: "absolute",
				top: "calc(100% + 4px)",
				right: 0,
				zIndex: 100,
				padding: "4px",
				display: "flex",
				gap: 4,
				maxWidth: "calc(100vw - 40px)",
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
