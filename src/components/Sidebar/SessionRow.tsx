import type { ActivityState } from "../../hooks/usePtyActivity";
import type { SessionRename } from "../../hooks/useRenameState";
import type { ClaudeSession } from "../../types";
import { sessionDisplayName, timeAgo } from "../../utils";
import { StatusDot } from "../StatusDot";
import { RenameInput } from "./RenameInput";

interface Props {
	session: ClaudeSession;
	isSelected: boolean;
	rename: SessionRename;
	activity: ActivityState | undefined;
	unread: boolean;
	registerRef: (id: string, el: HTMLDivElement | null) => void;
	onSelect: (session: ClaudeSession) => void;
	onStartRename: (session: ClaudeSession) => void;
	onContextMenu: (sessionId: string, x: number, y: number) => void;
	onCommitRename: (sessionId: string) => void;
}

/** One row in the unassigned-sessions list at the bottom of the sidebar. */
export function SessionRow({
	session,
	isSelected,
	rename,
	activity,
	unread,
	registerRef,
	onSelect,
	onStartRename,
	onContextMenu,
	onCommitRename,
}: Props) {
	const isRenaming = rename.id === session.session_id;
	const name = sessionDisplayName(session);
	const rowTint =
		activity === "computing"
			? "color-mix(in srgb, var(--status-computing, #f59e0b) 7%, transparent)"
			: unread
				? "color-mix(in srgb, var(--status-unread, #3b82f6) 7%, transparent)"
				: activity === "waiting"
					? "color-mix(in srgb, var(--status-waiting, #22c55e) 7%, transparent)"
					: undefined;
	const dragAttrs = !isRenaming
		? {
				"data-drag": "session",
				"data-drag-id": session.session_id,
				"data-drag-label": name,
			}
		: {};

	return (
		<div
			role="button"
			tabIndex={0}
			aria-current={isSelected ? "true" : undefined}
			ref={(el) => registerRef(session.session_id, el)}
			data-drop="session"
			data-session-id={session.session_id}
			{...dragAttrs}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 8,
				height: 32,
				background: isSelected
					? "color-mix(in srgb, var(--item-selected) 50%, transparent)"
					: (rowTint ?? "none"),
				borderRadius: 4,
				margin: "0 4px",
				padding: "0 12px",
				cursor: "grab",
				userSelect: "none",
				transition: "background 0.1s",
			}}
			onMouseEnter={(e) => {
				if (!isSelected) {
					e.currentTarget.style.background = rowTint ?? "var(--item-hover)";
				}
			}}
			onMouseLeave={(e) => {
				if (!isSelected && !(e.buttons & 1)) {
					e.currentTarget.style.background = rowTint ?? "none";
				}
			}}
			onClick={() => {
				if (!isRenaming) {
					onSelect(session);
				}
			}}
			onKeyDown={(e) => {
				if ((e.key === "Enter" || e.key === " ") && !isRenaming) {
					e.preventDefault();
					onSelect(session);
				} else if (!isRenaming && ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu")) {
					// WCAG 2.1.1 keyboard alternative to right-click. Anchor menu
					// at the row's bottom-left corner so it isn't off-screen.
					e.preventDefault();
					const rect = e.currentTarget.getBoundingClientRect();
					onContextMenu(session.session_id, rect.left + 8, rect.bottom);
				}
			}}
			onDoubleClick={() => {
				if (!isRenaming) {
					onStartRename(session);
				}
			}}
			onContextMenu={(e) => {
				e.preventDefault();
				e.stopPropagation();
				onContextMenu(session.session_id, e.clientX, e.clientY);
			}}
		>
			<StatusDot status={session.status} activity={activity} unread={unread} size={7} />
			{isRenaming ? (
				<RenameInput
					value={rename.value}
					inputRef={rename.inputRef}
					ariaLabel="Session name"
					fontSize={13}
					onChange={rename.setValue}
					onCommit={() => onCommitRename(session.session_id)}
					onCancel={rename.cancel}
				/>
			) : (
				<span
					style={{
						flex: 1,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
						fontWeight: isSelected ? 500 : 400,
						color: isSelected ? "var(--text-primary)" : "var(--text-secondary)",
						fontSize: 13,
					}}
				>
					{name}
				</span>
			)}
			{!isRenaming && session.git_branch && (
				<span
					style={{
						color: "var(--text-very-muted)",
						fontSize: 10,
						flexShrink: 0,
						maxWidth: 80,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
					}}
				>
					{session.project_name}/{session.git_branch}
				</span>
			)}
			{!isRenaming && (
				<span
					style={{
						color: "var(--text-very-muted)",
						fontSize: 11,
						flexShrink: 0,
					}}
				>
					{timeAgo(session.last_modified || session.started_at)}
				</span>
			)}
		</div>
	);
}
