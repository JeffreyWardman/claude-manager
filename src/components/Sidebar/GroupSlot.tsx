import type { ActivityState } from "../../hooks/usePtyActivity";
import type { SessionRename } from "../../hooks/useRenameState";
import type { ClaudeSession } from "../../types";
import { sessionDisplayName } from "../../utils";
import { StatusDot } from "../StatusDot";
import { RenameInput } from "./RenameInput";

interface Props {
	groupId: string;
	slotIdx: number;
	session: ClaudeSession | null;
	isActiveGroup: boolean;
	isSlotSelected: boolean;
	rename: SessionRename;
	activityMap: Map<string, ActivityState>;
	unreadSessions: Set<string>;
	onActivate: (groupId: string, slotIdx: number) => void;
	onHoverSlot: (idx: number | null) => void;
	onStartRename: (session: ClaudeSession) => void;
	onContextMenu: (sessionId: string, x: number, y: number) => void;
	onCommitRename: (sessionId: string) => void;
}

/** A single slot row inside a pane group's sidebar listing. */
export function GroupSlot({
	groupId,
	slotIdx,
	session,
	isActiveGroup,
	isSlotSelected,
	rename,
	activityMap,
	unreadSessions,
	onActivate,
	onHoverSlot,
	onStartRename,
	onContextMenu,
	onCommitRename,
}: Props) {
	const dragAttrs = session
		? {
				"data-drag": "session",
				"data-drag-id": session.session_id,
				"data-drag-label": session.display_name || session.project_name,
			}
		: {};
	return (
		<div
			role="button"
			tabIndex={0}
			aria-current={isSlotSelected ? "true" : undefined}
			data-drop="group-slot"
			data-group-id={groupId}
			data-slot-idx={slotIdx}
			{...dragAttrs}
			style={{
				display: "flex",
				alignItems: "center",
				height: 24,
				borderRadius: 4,
				padding: "0 8px",
				gap: 6,
				background: isSlotSelected
					? "color-mix(in srgb, var(--item-selected) 50%, transparent)"
					: "none",
				cursor: session ? "grab" : "default",
				userSelect: "none",
				transition: "all 0.1s",
			}}
			onClick={() => {
				if (session) {
					onActivate(groupId, slotIdx);
				}
			}}
			onDoubleClick={() => {
				if (session) {
					onStartRename(session);
				}
			}}
			onKeyDown={(e) => {
				if ((e.key === "Enter" || e.key === " ") && session) {
					e.preventDefault();
					onActivate(groupId, slotIdx);
				} else if (session && ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu")) {
					e.preventDefault();
					const rect = e.currentTarget.getBoundingClientRect();
					onContextMenu(session.session_id, rect.left + 8, rect.bottom);
				}
			}}
			onContextMenu={
				session
					? (e) => {
							e.preventDefault();
							e.stopPropagation();
							onContextMenu(session.session_id, e.clientX, e.clientY);
						}
					: undefined
			}
			onMouseEnter={(e) => {
				if (session && !isSlotSelected) {
					e.currentTarget.style.background = "var(--item-hover)";
				}
				if (isActiveGroup) {
					onHoverSlot(slotIdx);
				}
			}}
			onMouseLeave={(e) => {
				if (!isSlotSelected && !(e.buttons & 1)) {
					e.currentTarget.style.background = "none";
				}
				onHoverSlot(null);
			}}
		>
			<span
				style={{
					fontSize: 10,
					color: "var(--accent)",
					fontWeight: 600,
					flexShrink: 0,
					pointerEvents: "none",
				}}
			>
				{slotIdx + 1}
			</span>
			{session ? (
				<>
					<StatusDot
						status={session.status}
						activity={activityMap.get(session.session_id)}
						unread={unreadSessions.has(session.session_id)}
						size={5}
					/>
					{rename.id === session.session_id ? (
						<RenameInput
							value={rename.value}
							inputRef={rename.inputRef}
							ariaLabel="Session name"
							fontSize={11}
							onChange={rename.setValue}
							onCommit={() => onCommitRename(session.session_id)}
							onCancel={rename.cancel}
						/>
					) : (
						<span
							style={{
								fontSize: 11,
								color: isSlotSelected ? "var(--text-primary)" : "var(--text-secondary)",
								fontWeight: isSlotSelected ? 500 : 400,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
								flex: 1,
								pointerEvents: "none",
							}}
						>
							{sessionDisplayName(session)}
						</span>
					)}
				</>
			) : (
				<span
					aria-hidden="true"
					style={{
						fontSize: 11,
						color: "var(--text-very-muted)",
						fontStyle: "italic",
						pointerEvents: "none",
						userSelect: "none",
						WebkitUserSelect: "none",
					}}
				>
					empty
				</span>
			)}
		</div>
	);
}
