import type { CSSProperties } from "react";
import type { ClaudeSession, PaneGroup } from "../../types";
import { MenuItem } from "../MenuItem";
import { PositionedMenu } from "../PositionedMenu";
import { popoverPanelStyle } from "./styles";

const MENU_CONTAINER_STYLE: CSSProperties = {
	...popoverPanelStyle,
	minWidth: 140,
};

const MENU_DIVIDER_STYLE: CSSProperties = {
	height: 1,
	background: "var(--border)",
	margin: "4px 0",
};

interface GroupContextMenuProps {
	x: number;
	y: number;
	groupId: string;
	groups: PaneGroup[];
	onRename: (group: PaneGroup) => void;
	onDelete: (groupId: string) => void;
	onClose: () => void;
}

export function GroupContextMenu({
	x,
	y,
	groupId,
	groups,
	onRename,
	onDelete,
	onClose,
}: GroupContextMenuProps) {
	return (
		<PositionedMenu
			x={x}
			y={y}
			role="menu"
			aria-label="Group actions"
			onMouseDown={(e) => e.stopPropagation()}
			style={MENU_CONTAINER_STYLE}
		>
			<MenuItem
				onClick={() => {
					const g = groups.find((g) => g.id === groupId);
					if (g) {
						onRename(g);
					}
					onClose();
				}}
			>
				Rename
			</MenuItem>
			<div style={MENU_DIVIDER_STYLE} />
			<MenuItem
				variant="danger"
				onClick={() => {
					onDelete(groupId);
					onClose();
				}}
			>
				Delete group
			</MenuItem>
		</PositionedMenu>
	);
}

interface GroupSlotContextMenuProps {
	x: number;
	y: number;
	sessionId: string;
	sessions: ClaudeSession[];
	onRenameSession: (session: ClaudeSession) => void;
	onRemoveFromGroup: (sessionId: string) => void;
	onClose: () => void;
	sessionActions: (session: ClaudeSession, close: () => void) => React.ReactNode;
}

export function GroupSlotContextMenu({
	x,
	y,
	sessionId,
	sessions,
	onRenameSession,
	onRemoveFromGroup,
	onClose,
	sessionActions,
}: GroupSlotContextMenuProps) {
	const session = sessions.find((s) => s.session_id === sessionId);
	return (
		<PositionedMenu
			x={x}
			y={y}
			role="menu"
			aria-label="Slot actions"
			onMouseDown={(e) => e.stopPropagation()}
			style={MENU_CONTAINER_STYLE}
		>
			<MenuItem
				onClick={() => {
					if (session) {
						onRenameSession(session);
					}
					onClose();
				}}
			>
				Rename
			</MenuItem>
			<MenuItem
				onClick={() => {
					onRemoveFromGroup(sessionId);
					onClose();
				}}
			>
				Remove from group
			</MenuItem>
			<div style={MENU_DIVIDER_STYLE} />
			{session ? sessionActions(session, onClose) : null}
		</PositionedMenu>
	);
}

interface SessionContextMenuProps {
	x: number;
	y: number;
	sessionId: string;
	sessions: ClaudeSession[];
	groups: PaneGroup[];
	onAddToGroup: (groupId: string, sessionId: string) => void;
	onRemoveFromGroup: (sessionId: string) => void;
	onClose: () => void;
	sessionActions: (session: ClaudeSession, close: () => void) => React.ReactNode;
}

export function SessionContextMenu({
	x,
	y,
	sessionId,
	sessions,
	groups,
	onAddToGroup,
	onRemoveFromGroup,
	onClose,
	sessionActions,
}: SessionContextMenuProps) {
	const session = sessions.find((s) => s.session_id === sessionId);
	if (!session) {
		return null;
	}
	const inAnyGroup = groups.some((g) => g.slots.includes(session.session_id));
	const availableGroups = groups.filter((g) => !g.slots.includes(session.session_id));
	return (
		<PositionedMenu
			x={x}
			y={y}
			role="menu"
			aria-label="Session actions"
			onMouseDown={(e) => e.stopPropagation()}
			style={MENU_CONTAINER_STYLE}
		>
			{groups.length > 0 && (
				<>
					{availableGroups.map((g) => (
						<MenuItem
							key={g.id}
							onClick={() => {
								onAddToGroup(g.id, session.session_id);
								onClose();
							}}
						>
							Add to {g.name}
						</MenuItem>
					))}
					{inAnyGroup && (
						<MenuItem
							onClick={() => {
								onRemoveFromGroup(session.session_id);
								onClose();
							}}
						>
							Remove from group
						</MenuItem>
					)}
					<div style={MENU_DIVIDER_STYLE} />
				</>
			)}
			{sessionActions(session, onClose)}
		</PositionedMenu>
	);
}
