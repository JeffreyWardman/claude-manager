import { useState } from "react";
import type { ActivityState } from "../hooks/usePtyActivity";
import { readString, StorageKeys } from "../storage";
import type { ClaudeSession } from "../types";
import { defaultShell, formatCwd, sessionDisplayName } from "../utils";
import { StatusDot } from "./StatusDot";
import { TabStrip } from "./TabStrip";
import { TerminalPane } from "./TerminalPane";

interface Props {
	session: ClaudeSession | null;
	gridSlotIdx?: number;
	onGridClose?: () => void;
	activityMap?: Map<string, ActivityState>;
	unreadSessions?: Set<string>;
	focused?: boolean;
	configDir?: string;
	reloadVersion?: number;
}

type View = "claude" | "terminal" | "split";

export function MainPane({
	session,
	gridSlotIdx,
	onGridClose,
	activityMap,
	unreadSessions,
	focused,
	configDir,
	reloadVersion = 0,
}: Props) {
	const [view, setView] = useState<View>("claude");

	if (!session) {
		return (
			<div
				data-tauri-drag-region
				className="flex flex-col items-center justify-center flex-1 h-full"
				style={{ color: "var(--text-very-muted)" }}
			>
				<div aria-hidden="true" style={{ fontSize: 32, marginBottom: 12, pointerEvents: "none" }}>
					◆
				</div>
				<div style={{ fontSize: 13, pointerEvents: "none" }}>Select a session</div>
				<div
					style={{
						fontSize: 11,
						marginTop: 4,
						color: "var(--text-very-muted)",
						pointerEvents: "none",
					}}
				>
					⌘T to start a new session
				</div>
			</div>
		);
	}

	const shellId = `${session.session_id}-shell`;

	const showClaude = view === "claude" || view === "split";
	const showShell = view === "terminal" || view === "split";

	const inGrid = gridSlotIdx !== undefined;
	const isUnread = unreadSessions?.has(session.session_id) ?? false;

	return (
		<div
			className="flex flex-col flex-1 h-full"
			style={{
				background: "var(--bg-main)",
				boxShadow: isUnread
					? "inset 0 0 0 1px color-mix(in srgb, var(--status-unread, #3b82f6) 25%, transparent)"
					: undefined,
			}}
		>
			{/* Header */}
			<div
				{...(!inGrid ? { "data-tauri-drag-region": true } : {})}
				{...(inGrid
					? {
							"data-drag": "pane",
							"data-drag-idx": String(gridSlotIdx),
							"data-drag-label": session.display_name || session.project_name,
						}
					: {})}
				className="flex items-center gap-2 px-4"
				style={{
					height: inGrid ? 40 : 56,
					paddingTop: inGrid ? 0 : 24,
					borderBottom: "1px solid var(--border)",
					flexShrink: 0,
					cursor: inGrid ? "grab" : undefined,
					background: isUnread
						? "color-mix(in srgb, var(--status-unread, #3b82f6) 6%, transparent)"
						: undefined,
				}}
			>
				{inGrid && (
					<span
						style={{
							fontSize: 10,
							color: "var(--text-very-muted)",
							userSelect: "none",
							marginRight: 2,
						}}
					>
						⠿
					</span>
				)}
				<StatusDot
					status={session.status}
					activity={activityMap?.get(session.session_id)}
					unread={unreadSessions?.has(session.session_id)}
					focused={focused}
					size={8}
				/>
				<div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
					<span
						style={{
							fontSize: 13,
							fontWeight: 500,
							color: "var(--text-primary)",
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}
					>
						{sessionDisplayName(session)}
					</span>
					<span
						style={{
							fontSize: 10,
							color: "var(--text-very-muted)",
							lineHeight: 1.2,
						}}
					>
						{formatCwd(session.cwd)}
						{session.pid > 0 ? ` · pid ${session.pid}` : ""}
					</span>
				</div>

				{/* View tabs */}
				<TabStrip
					variant="minimal"
					ariaLabel="View mode"
					containerStyle={{
						marginLeft: "auto",
						display: "flex",
						alignItems: "center",
						gap: 4,
					}}
					tabs={[
						{ id: "claude" as View, label: "CLAUDE" },
						{ id: "terminal" as View, label: "TERMINAL" },
						{ id: "split" as View, label: "⧉", ariaLabel: "Split view" },
					]}
					active={view}
					onSelect={(next) => {
						// Split toggles back to claude when re-selected.
						setView((v) => (next === "split" && v === "split" ? "claude" : next));
					}}
				/>
				<div style={{ display: "flex", alignItems: "center" }}>
					{onGridClose && (
						<button
							type="button"
							aria-label="Remove from grid"
							onClick={(e) => {
								e.stopPropagation();
								onGridClose();
							}}
							style={{
								background: "none",
								border: "none",
								cursor: "pointer",
								fontSize: 14,
								color: "var(--text-very-muted)",
								padding: "4px 6px",
								minHeight: 24,
								minWidth: 24,
								marginLeft: 4,
								lineHeight: 1,
							}}
							onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text-secondary)")}
							onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-very-muted)")}
						>
							×
						</button>
					)}
				</div>
			</div>

			{/* Content */}
			<div className="flex flex-1 overflow-hidden" style={{ minHeight: 0, position: "relative" }}>
				{isUnread && (
					<div
						aria-hidden="true"
						style={{
							position: "absolute",
							inset: 0,
							background: "color-mix(in srgb, var(--status-unread, #3b82f6) 4%, transparent)",
							pointerEvents: "none",
							zIndex: 1,
						}}
					/>
				)}
				{showClaude && (
					<div
						style={{
							flex: 1,
							minWidth: 0,
							borderRight: showShell ? "1px solid var(--border)" : undefined,
						}}
					>
						<TerminalPane
							key={`${session.session_id}-${reloadVersion}`}
							ptyId={session.session_id}
							cwd={session.cwd}
							configDir={configDir}
						/>
					</div>
				)}
				{showShell && (
					<div style={{ flex: 1, minWidth: 0 }}>
						<TerminalPane
							ptyId={shellId}
							cwd={session.cwd}
							cmd={readString(StorageKeys.defaultShell, "") || defaultShell()}
							configDir={configDir}
						/>
					</div>
				)}
			</div>
		</div>
	);
}
