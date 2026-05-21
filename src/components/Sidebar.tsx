import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getDragPayload } from "../dragState";
import type { ActivityState } from "../hooks/usePtyActivity";
import { useRenameState } from "../hooks/useRenameState";
import { useSidebarKeyboardNav } from "../hooks/useSidebarKeyboardNav";
import type { GroupMode, SortMode, StatusFilter } from "../sidebarUtils";
import {
	containsMatch,
	groupByLocation,
	groupByStatus,
	sessionMatchesFolder,
	sessionMatchesSearch,
	sortSessions,
} from "../sidebarUtils";
import { readEnum, readJSON, StorageKeys, writeJSON } from "../storage";
import type { ClaudeSession, PaneGroup, PaneLayout, Profile } from "../types";
import { parseWindowNumber, sanitizeRenameText, sendRenameToPty } from "../utils";
import { MenuItem } from "./MenuItem";
import { GroupContextMenu, GroupSlotContextMenu, SessionContextMenu } from "./Sidebar/ContextMenus";
import { GroupRow } from "./Sidebar/GroupRow";
import { SectionHeaderButton } from "./Sidebar/SectionHeaderButton";
import { SessionRow } from "./Sidebar/SessionRow";
import { SidebarFooter } from "./Sidebar/SidebarFooter";
import { SidebarHeader } from "./Sidebar/SidebarHeader";
import { SidebarSearch } from "./Sidebar/SidebarSearch";
import { hoverColor, iconBtn } from "./Sidebar/styles";

interface Props {
	sessions: ClaudeSession[];
	selectedId: string | null;
	groups: PaneGroup[];
	activeGroupId: string | null;
	activityMap: Map<string, ActivityState>;
	width: number;
	onSelect: (session: ClaudeSession) => void;
	onActivateGroup: (id: string) => void;
	onActivateGroupAtSlot: (groupId: string, slotIdx: number) => void;
	onCreateGroup: () => void;
	onDeleteGroup: (id: string) => void;
	onRenameGroup: (id: string, name: string) => void;
	onChangeLayout: (id: string, layout: PaneLayout) => void;
	onRemoveFromGroup: (sessionId: string) => void;
	onAddToGroup: (groupId: string, sessionId: string) => void;
	onOpenPalette: () => void;
	onOpenSettings: () => void;
	onOpenNewSession: () => void;
	onRefresh: () => void;
	enabledLayouts: PaneLayout[];
	unreadSessions: Set<string>;
	onHoverSlot: (idx: number | null) => void;
	profiles: Profile[];
	activeProfile: Profile | null;
	onSwitchProfile: (id: string) => void;
	configDir: string;
	dndActive?: boolean;
}

interface ContextMenu {
	sessionId: string;
	x: number;
	y: number;
}

export function Sidebar({
	sessions,
	selectedId,
	groups,
	activeGroupId,
	activityMap,
	width,
	onSelect,
	onActivateGroup,
	onActivateGroupAtSlot,
	onCreateGroup,
	onDeleteGroup,
	onRenameGroup,
	onChangeLayout,
	onRemoveFromGroup,
	onAddToGroup,
	onOpenPalette,
	onOpenSettings,
	onOpenNewSession,
	onRefresh,
	enabledLayouts,
	unreadSessions,
	onHoverSlot,
	profiles,
	activeProfile,
	onSwitchProfile,
	configDir,
	dndActive,
}: Props) {
	const [sidebarSearch, setSidebarSearch] = useState("");
	const searchRef = useRef<HTMLInputElement>(null);
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
		const isRecord = (v: unknown): v is Record<string, boolean> =>
			typeof v === "object" && v !== null && !Array.isArray(v);
		return readJSON(StorageKeys.sidebarCollapsed, { OFFLINE: true }, isRecord);
	});
	const toggleCollapsed = useCallback((key: string) => {
		setCollapsed((c) => {
			const next = { ...c, [key]: !c[key] };
			writeJSON(StorageKeys.sidebarCollapsed, next);
			return next;
		});
	}, []);
	const [groupsCollapsed, setGroupsCollapsed] = useState(false);
	const [focusActiveGroup, setFocusActiveGroup] = useState(false);
	const [groupMode, setGroupMode] = useState<GroupMode>(() =>
		readEnum<GroupMode>(StorageKeys.sidebarGroupMode, ["status", "location"], "status"),
	);
	const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
		readEnum<StatusFilter>(StorageKeys.sidebarStatusFilter, ["all", "active", "offline"], "all"),
	);
	const [sortMode, setSortMode] = useState<SortMode>(() =>
		readEnum<SortMode>(StorageKeys.sidebarSortMode, ["date", "alpha", "active"], "date"),
	);
	const rename = useRenameState();
	const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
	const [layoutPickerGroupId, setLayoutPickerGroupId] = useState<string | null>(null);
	const [groupContextMenu, setGroupContextMenu] = useState<{
		groupId: string;
		x: number;
		y: number;
	} | null>(null);
	const [groupSlotContextMenu, setGroupSlotContextMenu] = useState<{
		sessionId: string;
		x: number;
		y: number;
	} | null>(null);
	const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
	const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
	// Per-window for the component's lifetime; no need for useMemo.
	const windowNumber = parseWindowNumber(getCurrentWebviewWindow().label);

	const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

	useEffect(() => {
		if (
			!contextMenu &&
			!layoutPickerGroupId &&
			!groupSlotContextMenu &&
			!groupContextMenu &&
			!filterDropdownOpen &&
			!profileDropdownOpen
		) {
			return;
		}
		const close = () => {
			setContextMenu(null);
			setLayoutPickerGroupId(null);
			setGroupSlotContextMenu(null);
			setGroupContextMenu(null);
			setFilterDropdownOpen(false);
			setProfileDropdownOpen(false);
		};
		window.addEventListener("mousedown", close);
		window.addEventListener("blur", close);
		return () => {
			window.removeEventListener("mousedown", close);
			window.removeEventListener("blur", close);
		};
	}, [
		contextMenu,
		layoutPickerGroupId,
		groupSlotContextMenu,
		groupContextMenu,
		filterDropdownOpen,
		profileDropdownOpen,
	]);

	const filteredSessions = useMemo(
		() =>
			sortSessions(
				statusFilter === "all" ? sessions : sessions.filter((s) => s.status === statusFilter),
				sortMode,
			),
		[sessions, statusFilter, sortMode],
	);

	const { searchMode, searchQuery } = useMemo(() => {
		const rawSearch = sidebarSearch.trim();
		const mode = rawSearch.startsWith("@group:")
			? "group"
			: rawSearch.startsWith("@tab:")
				? "session"
				: rawSearch.startsWith("@folder:")
					? "folder"
					: "all";
		const prefixLen = mode === "group" ? 7 : mode === "session" ? 5 : mode === "folder" ? 8 : 0;
		return {
			searchMode: mode,
			searchQuery: rawSearch.slice(prefixLen).toLowerCase().trim(),
		};
	}, [sidebarSearch]);

	const matchSession = searchMode === "folder" ? sessionMatchesFolder : sessionMatchesSearch;

	const filteredGroups = useMemo(() => {
		if (!searchQuery) {
			return groups;
		}
		const groupHasMatchingSession = (g: PaneGroup) =>
			g.slots.some((sid) => {
				if (!sid) {
					return false;
				}
				const s = sessions.find((s) => s.session_id === sid);
				return s && matchSession(s, searchQuery);
			});
		return groups.filter((g) => {
			if (searchMode === "session" || searchMode === "folder") {
				return groupHasMatchingSession(g);
			}
			if (containsMatch(g.name, searchQuery)) {
				return true;
			}
			if (searchMode === "group") {
				return false;
			}
			return groupHasMatchingSession(g);
		});
	}, [groups, sessions, searchMode, searchQuery, matchSession]);

	const visibleGroups = useMemo(
		() =>
			focusActiveGroup && activeGroupId
				? filteredGroups.filter((g) => g.id === activeGroupId)
				: filteredGroups,
		[filteredGroups, focusActiveGroup, activeGroupId],
	);

	const searchFilteredSessions = useMemo(
		() =>
			searchQuery
				? searchMode === "group"
					? []
					: filteredSessions.filter((s) => matchSession(s, searchQuery))
				: filteredSessions,
		[filteredSessions, searchMode, searchQuery, matchSession],
	);

	const startRename = useCallback(
		(session: ClaudeSession) => {
			rename.session.start(session);
			setContextMenu(null);
		},
		[rename.session],
	);

	async function commitRename(sessionId: string) {
		// Guard against a stale onBlur firing after the user started a different
		// rename — without this, the trailing `cancel()` would clear the new
		// rename mid-edit, and an `await rename_session(otherSession, value)` ran
		// with the *new* rename's value.
		if (rename.session.id !== sessionId) {
			return;
		}
		// Snapshot the value before yielding to the event loop.
		const trimmed = sanitizeRenameText(rename.session.value.trim());
		// Cancel synchronously so a concurrent re-entry sees an empty rename.
		rename.session.cancel();
		try {
			await invoke("rename_session", { sessionId, name: trimmed });
			if (trimmed && activityMap.get(sessionId) === "waiting") {
				await sendRenameToPty(sessionId, trimmed);
			}
			onRefresh();
		} catch (e) {
			console.error(e);
		}
	}

	function commitRenameGroup(id: string) {
		if (rename.group.id !== id) {
			return;
		}
		const trimmed = rename.group.value.trim();
		rename.group.cancel();
		if (trimmed) {
			onRenameGroup(id, trimmed);
		}
	}

	async function deleteSession(sessionId: string) {
		setContextMenu(null);
		const { ask } = await import("@tauri-apps/plugin-dialog");
		const confirmed = await ask(
			"This will permanently delete the conversation file. This cannot be undone.",
			{ title: "Delete session?", kind: "warning" },
		);
		if (!confirmed) {
			return;
		}
		try {
			await invoke("delete_session", { configDir, sessionId });
			onRefresh();
		} catch (e) {
			console.error(e);
		}
	}

	function sessionActions(session: ClaudeSession, onDone: () => void) {
		return (["Rename", "Delete"] as const).map((action) => (
			<MenuItem
				key={action}
				variant={action === "Delete" ? "danger" : "default"}
				onClick={() => {
					if (action === "Rename") {
						startRename(session);
					} else if (action === "Delete") {
						deleteSession(session.session_id);
					}
					onDone();
				}}
			>
				{action}
			</MenuItem>
		));
	}

	// Sessions assigned to any group are shown in the groups section — hide from sessions list
	const sessionsInGroups = useMemo(
		() =>
			new Set(
				groupsCollapsed
					? []
					: visibleGroups.flatMap((g) => g.slots.filter((s): s is string => s !== null)),
			),
		[groupsCollapsed, visibleGroups],
	);
	const unassignedSessions = useMemo(
		() => searchFilteredSessions.filter((s) => !sessionsInGroups.has(s.session_id)),
		[searchFilteredSessions, sessionsInGroups],
	);

	// When the user drags a session that's currently inside a group, the
	// session-list area becomes an "ungroup" drop target. Derived once per
	// render so the IIFE stays out of the JSX.
	const isDraggingGroupedSession = (() => {
		const dragPayload = dndActive ? getDragPayload() : null;
		return dragPayload?.type === "session" && sessionsInGroups.has(dragPayload.sessionId);
	})();

	useSidebarKeyboardNav({
		sessions,
		// Navigate the actually-rendered unassigned list, not the pre-search
		// filteredSessions (which would jump to hidden items under an active
		// search query).
		filteredSessions: unassignedSessions,
		selectedId,
		anyRenameOpen: rename.anyOpen,
		itemRefs,
		onSelect,
		startRename,
	});
	const sessionGroups = useMemo(
		() =>
			groupMode === "status"
				? groupByStatus(unassignedSessions, sortMode)
				: groupByLocation(unassignedSessions, sortMode),
		[unassignedSessions, groupMode, sortMode],
	);

	return (
		<div
			className="flex flex-col h-full overflow-hidden"
			style={{
				background: "var(--bg-sidebar)",
				width,
				flexShrink: 0,
				userSelect: "none",
				WebkitUserSelect: "none",
			}}
		>
			<SidebarHeader
				windowNumber={windowNumber}
				statusFilter={statusFilter}
				setStatusFilter={setStatusFilter}
				sortMode={sortMode}
				setSortMode={setSortMode}
				groupMode={groupMode}
				setGroupMode={setGroupMode}
				focusActiveGroup={focusActiveGroup}
				setFocusActiveGroup={setFocusActiveGroup}
				filterDropdownOpen={filterDropdownOpen}
				setFilterDropdownOpen={setFilterDropdownOpen}
				onOpenNewSession={onOpenNewSession}
			/>

			<SidebarSearch
				value={sidebarSearch}
				onChange={setSidebarSearch}
				width={width}
				inputRef={searchRef}
			/>

			{/* Scrollable content */}
			<div className="flex-1 overflow-y-scroll flex flex-col" style={{ paddingTop: 4 }}>
				{/* ── GROUPS SECTION ── */}
				<div style={{ padding: "0 4px 8px" }}>
					<div
						data-drop="new-group"
						style={{
							display: "flex",
							alignItems: "center",
							padding: "2px 8px",
							gap: 4,
						}}
					>
						<SectionHeaderButton
							ariaLabel={`${groupsCollapsed ? "Expand" : "Collapse"} groups section`}
							label="GROUPS"
							collapsed={groupsCollapsed}
							onToggle={() => setGroupsCollapsed((c) => !c)}
						/>
						<button
							type="button"
							aria-label="New group"
							onClick={onCreateGroup}
							style={{ ...iconBtn, fontSize: 16, color: "var(--text-muted)" }}
							{...hoverColor("var(--text-muted)", "var(--accent)")}
						>
							+
						</button>
					</div>

					{!groupsCollapsed &&
						visibleGroups.map((group) => (
							<GroupRow
								key={group.id}
								group={group}
								isActive={group.id === activeGroupId}
								isCollapsedGroup={!!collapsed[group.id]}
								showLayoutPicker={layoutPickerGroupId === group.id}
								rename={rename}
								sessions={sessions}
								selectedId={selectedId}
								activeGroupId={activeGroupId}
								activityMap={activityMap}
								unreadSessions={unreadSessions}
								enabledLayouts={enabledLayouts}
								groupContextMenuOpen={!!groupContextMenu}
								sidebarWidth={width}
								toggleCollapsed={toggleCollapsed}
								onActivateGroup={onActivateGroup}
								onActivateGroupAtSlot={onActivateGroupAtSlot}
								onChangeLayout={onChangeLayout}
								onDeleteGroup={onDeleteGroup}
								onHoverSlot={onHoverSlot}
								startRename={startRename}
								commitRename={commitRename}
								commitRenameGroup={commitRenameGroup}
								setLayoutPickerGroupId={setLayoutPickerGroupId}
								openGroupContextMenu={(id, x, y) => setGroupContextMenu({ groupId: id, x, y })}
								openSlotContextMenu={(sid, x, y) =>
									setGroupSlotContextMenu({ sessionId: sid, x, y })
								}
							/>
						))}

					{groups.length === 0 && !groupsCollapsed && (
						<div
							data-drop="new-group"
							style={{
								padding: "4px 12px 4px",
								fontSize: 11,
								color: "var(--text-very-muted)",
								fontStyle: "italic",
							}}
						>
							No groups yet — click + to create one
						</div>
					)}
				</div>

				{/* ── SESSIONS SECTION ── */}
				{isDraggingGroupedSession ? (
					<div
						data-drop="ungroup"
						style={{
							flex: 1,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							border: "2px dashed var(--accent)",
							borderRadius: 8,
							margin: "0 8px 8px",
						}}
					>
						<span
							style={{
								fontSize: 12,
								fontWeight: 600,
								color: "var(--text-muted)",
								letterSpacing: "0.04em",
							}}
						>
							DROP TO UNGROUP
						</span>
					</div>
				) : (
					<div>
						{sessionGroups.map((group) => {
							const isCollapsed = collapsed[group.label];
							return (
								<div key={group.label}>
									<SectionHeaderButton
										ariaLabel={`${isCollapsed ? "Expand" : "Collapse"} ${group.label} sessions`}
										label={group.label}
										collapsed={isCollapsed}
										count={group.sessions.length}
										onToggle={() => toggleCollapsed(group.label)}
										className="flex items-center gap-1 w-full px-4 py-1"
									/>

									{!isCollapsed &&
										group.sessions.map((session) => (
											<SessionRow
												key={session.session_id}
												session={session}
												isSelected={session.session_id === selectedId}
												rename={rename.session}
												activity={activityMap.get(session.session_id)}
												unread={unreadSessions.has(session.session_id)}
												registerRef={(id, el) => {
													if (el) {
														itemRefs.current.set(id, el);
													} else {
														itemRefs.current.delete(id);
													}
												}}
												onSelect={onSelect}
												onStartRename={startRename}
												onContextMenu={(sid, x, y) => setContextMenu({ sessionId: sid, x, y })}
												onCommitRename={commitRename}
											/>
										))}
								</div>
							);
						})}

						{sessions.length === 0 && (
							<div
								className="px-4 py-8 text-center"
								style={{ color: "var(--text-muted)", fontSize: 12 }}
							>
								No Claude Code sessions found.
								<br />
								<span style={{ fontSize: 11, marginTop: 4, display: "block" }}>
									Start one in your terminal.
								</span>
							</div>
						)}
						{/* end sessions wrapper */}
					</div>
				)}
			</div>
			{/* end scrollable content */}

			<SidebarFooter
				profiles={profiles}
				activeProfile={activeProfile}
				onOpenPalette={onOpenPalette}
				onOpenSettings={onOpenSettings}
				onSwitchProfile={onSwitchProfile}
				profileDropdownOpen={profileDropdownOpen}
				setProfileDropdownOpen={setProfileDropdownOpen}
			/>

			{groupContextMenu && (
				<GroupContextMenu
					x={groupContextMenu.x}
					y={groupContextMenu.y}
					groupId={groupContextMenu.groupId}
					groups={groups}
					onRename={rename.group.start}
					onDelete={onDeleteGroup}
					onClose={() => setGroupContextMenu(null)}
				/>
			)}

			{groupSlotContextMenu && (
				<GroupSlotContextMenu
					x={groupSlotContextMenu.x}
					y={groupSlotContextMenu.y}
					sessionId={groupSlotContextMenu.sessionId}
					sessions={sessions}
					onRenameSession={startRename}
					onRemoveFromGroup={onRemoveFromGroup}
					onClose={() => setGroupSlotContextMenu(null)}
					sessionActions={sessionActions}
				/>
			)}

			{contextMenu && (
				<SessionContextMenu
					x={contextMenu.x}
					y={contextMenu.y}
					sessionId={contextMenu.sessionId}
					sessions={sessions}
					groups={groups}
					onAddToGroup={onAddToGroup}
					onRemoveFromGroup={onRemoveFromGroup}
					onClose={() => setContextMenu(null)}
					sessionActions={sessionActions}
				/>
			)}
		</div>
	);
}
