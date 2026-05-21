import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CommandPalette } from "./components/CommandPalette";
import { ConversationSearch } from "./components/ConversationSearch";
import { GridLayout } from "./components/GridLayout";
import { MainPane } from "./components/MainPane";
import { NewSessionModal } from "./components/NewSessionModal";
import { Settings } from "./components/Settings";
import { Sidebar } from "./components/Sidebar";
import { SidebarResizer } from "./components/SidebarResizer";
import { TerminalPane } from "./components/TerminalPane";
import { pruneUnknownSlots, removeFromGroup, SLOT_COUNTS } from "./groupOps";
import { useDockBadge } from "./hooks/useDockBadge";
import { useGroupActions } from "./hooks/useGroupActions";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useNewSession } from "./hooks/useNewSession";
import { usePendingRekey } from "./hooks/usePendingRekey";
import { usePendingRenameFlush } from "./hooks/usePendingRenameFlush";
import { useProfiles } from "./hooks/useProfiles";
import { usePtyActivity } from "./hooks/usePtyActivity";
import { useReloadActiveSessions } from "./hooks/useReloadActiveSessions";
import { useSessions } from "./hooks/useSessions";
import { useUnreadTracking } from "./hooks/useUnreadTracking";
import {
	isSessionIgnored,
	isSessionOlderThan,
	isSessionStale,
	parseIgnorePatterns,
} from "./sidebarUtils";
import {
	activeGroupKey,
	loadGroups,
	readBool,
	readJSON,
	readPositiveNumber,
	readString,
	removeKey,
	StorageKeys,
	writeBool,
	writeGroups,
	writeJSON,
	writeNumber,
	writeString,
} from "./storage";
import { ThemeProvider } from "./ThemeContext";
import type { ClaudeSession, PaneGroup, PaneLayout } from "./types";
import { useDragDrop } from "./useDragDrop";

const MIN_SIDEBAR_WIDTH = 160;
const MAX_SIDEBAR_WIDTH = 480;

function AppInner() {
	const { profiles, visibleProfiles, refresh: refreshProfiles, saveProfiles } = useProfiles();

	const [activeProfileId, setActiveProfileId] = useState<string | null>(() => {
		const params = new URLSearchParams(window.location.search);
		return params.get("profile");
	});

	const activeProfile =
		visibleProfiles.find((p) => p.id === activeProfileId) ?? visibleProfiles[0] ?? null;
	const configDir = activeProfile?.path ?? "";

	const [maxSessions, setMaxSessions] = useState(() => {
		const fromLegacy = readPositiveNumber(StorageKeys.maxOfflineSessionsLegacy, 0);
		return readPositiveNumber(StorageKeys.maxSessions, fromLegacy > 0 ? fromLegacy : 50);
	});
	const { sessions, loading, refresh } = useSessions(configDir, maxSessions);
	const [unreadSessions, setUnreadSessions] = useState<Set<string>>(new Set());
	const clearUnread = useCallback((id: string) => {
		setUnreadSessions((s) => {
			if (!s.has(id)) {
				return s;
			}
			const next = new Set(s);
			next.delete(id);
			return next;
		});
	}, []);
	const configDirRef = useRef(configDir);
	configDirRef.current = configDir;
	const sessionsRef = useRef(sessions);
	sessionsRef.current = sessions;

	const [standaloneSelectedId, setStandaloneSelectedId] = useState<string | null>(null);
	const { pendingPty, setPendingPty, handleNewSession } = useNewSession({
		configDirRef,
		refresh,
		sessionsRef,
		setStandaloneSelectedId,
	});

	const [groups, setGroups] = useState<PaneGroup[]>(() => loadGroups(configDir));
	const persistGroups = useCallback(
		(nextOrFn: PaneGroup[] | ((prev: PaneGroup[]) => PaneGroup[])) => {
			setGroups((prev) => {
				const next = typeof nextOrFn === "function" ? nextOrFn(prev) : nextOrFn;
				writeGroups(configDirRef.current, next);
				return next;
			});
		},
		[],
	);

	// Tracks PTYs being intentionally killed for respawn — handlePtyExit consults
	// this to skip slot-nulling for these ids.
	const reloadingIdsRef = useRef<Set<string>>(new Set());
	const handlePtyExit = useCallback(
		(sessionId: string) => {
			// Skip slot-nulling for intentional kills awaiting respawn (reloadActiveSessions).
			if (reloadingIdsRef.current.has(sessionId)) {
				reloadingIdsRef.current.delete(sessionId);
				return;
			}
			persistGroups((prev) => removeFromGroup(prev, sessionId));
			setStandaloneSelectedId((prev) => (prev === sessionId ? null : prev));
			setPendingPty((prev) => (prev?.tmpId === sessionId ? null : prev));
			clearUnread(sessionId);
		},
		[persistGroups, setPendingPty, clearUnread],
	);
	const trackedIds = useMemo(() => {
		const ids = sessions.map((s) => s.session_id);
		if (pendingPty && !ids.includes(pendingPty.tmpId)) {
			ids.push(pendingPty.tmpId);
		}
		return ids;
	}, [sessions, pendingPty]);
	const { activityMap, alivePtys } = usePtyActivity(trackedIds, clearUnread, handlePtyExit);

	const [ignorePatternsRaw, setIgnorePatternsRaw] = useState(() =>
		readString(StorageKeys.ignorePatterns, ""),
	);
	const ignorePatterns = useMemo(() => parseIgnorePatterns(ignorePatternsRaw), [ignorePatternsRaw]);

	const [hideStaleEnabled, setHideStaleEnabled] = useState(() =>
		readBool(StorageKeys.hideStaleEnabled, false),
	);
	const [hideStaleMin, setHideStaleMin] = useState(() =>
		readPositiveNumber(StorageKeys.hideStaleMinMessages, 3),
	);
	const [hideOldEnabled, setHideOldEnabled] = useState(() =>
		readBool(StorageKeys.hideOldEnabled, false),
	);
	const [forceShowSessionIds, setForceShowSessionIds] = useState<Set<string>>(new Set());
	const [hideOldDays, setHideOldDays] = useState(() =>
		readPositiveNumber(StorageKeys.hideOldDays, 7),
	);

	// Override session status based on local PTY state and filter ignored sessions.
	// Sessions opened via conversation search bypass all filters via forceShowSessionIds.
	const liveSessions = useMemo(() => {
		const discovered = sessions
			.map((s) =>
				(activityMap.has(s.session_id) || alivePtys.has(s.session_id)) && s.status === "offline"
					? { ...s, status: "active" as const }
					: s,
			)
			.filter((s) => forceShowSessionIds.has(s.session_id) || !isSessionIgnored(s, ignorePatterns))
			.filter(
				(s) =>
					forceShowSessionIds.has(s.session_id) ||
					!(hideStaleEnabled && isSessionStale(s, hideStaleMin)),
			)
			.filter(
				(s) =>
					forceShowSessionIds.has(s.session_id) ||
					!(hideOldEnabled && isSessionOlderThan(s, hideOldDays)),
			);
		return discovered;
	}, [
		sessions,
		activityMap,
		alivePtys,
		ignorePatterns,
		hideStaleEnabled,
		hideStaleMin,
		hideOldEnabled,
		hideOldDays,
		forceShowSessionIds,
	]);

	const [activeGroupId, setActiveGroupId] = useState<string | null>(() =>
		localStorage.getItem(activeGroupKey(configDir)),
	);
	const activeGroupIdRef = useRef(activeGroupId);
	activeGroupIdRef.current = activeGroupId;

	// Reload groups when profile changes
	useEffect(() => {
		setGroups(loadGroups(configDir));
		setActiveGroupId(localStorage.getItem(activeGroupKey(configDir)));
	}, [configDir]);
	const [focusedSlotIdx, setFocusedSlotIdx] = useState(0);
	const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);
	const [paletteOpen, setPaletteOpen] = useState(false);
	const [conversationSearchOpen, setConversationSearchOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [newSessionOpen, setNewSessionOpen] = useState(false);
	const [sidebarVisible, setSidebarVisible] = useState(() =>
		readBool(StorageKeys.sidebarVisible, true),
	);
	const { reloadActiveSessions, reloadVersions, aliveSessionCount } = useReloadActiveSessions({
		alivePtys,
		pendingPty,
		reloadingIdsRef,
	});
	const [enabledLayouts, setEnabledLayouts] = useState<PaneLayout[]>(() => {
		const isPaneLayoutArray = (v: unknown): v is PaneLayout[] =>
			Array.isArray(v) && v.every((l) => typeof l === "string" && l in SLOT_COUNTS);
		const saved = readJSON<PaneLayout[]>(StorageKeys.enabledLayouts, [], isPaneLayoutArray);
		return saved.length > 0
			? saved
			: ["1x1", "2x1", "1x2", "2x2", "3x1", "3x2", "2+1", "1+2", "3+1", "1+3"];
	});
	const [sidebarWidth, setSidebarWidth] = useState(() =>
		readPositiveNumber(StorageKeys.sidebarWidth, 240),
	);

	const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null;

	// Re-read ignore patterns when settings closes
	const prevSettingsOpen = useRef(false);
	useEffect(() => {
		if (prevSettingsOpen.current && !settingsOpen) {
			setIgnorePatternsRaw(readString(StorageKeys.ignorePatterns, ""));
		}
		prevSettingsOpen.current = settingsOpen;
	}, [settingsOpen]);

	// Clear activeGroupId if the group was deleted
	useEffect(() => {
		if (activeGroupId && !groups.find((g) => g.id === activeGroupId)) {
			setActiveGroupId(null);
			removeKey(activeGroupKey(configDir));
		}
	}, [groups, activeGroupId, configDir]);

	const activateGroup = useCallback((id: string) => {
		setActiveGroupId(id);
		writeString(activeGroupKey(configDirRef.current), id);
		setFocusedSlotIdx(0);
		setStandaloneSelectedId(null);
	}, []);

	const groupActions = useGroupActions({
		persistGroups,
		activateGroup,
		activeGroupIdRef,
		configDirRef,
		enabledLayouts,
		setActiveGroupId,
		setStandaloneSelectedId,
		setFocusedSlotIdx,
	});
	const {
		handleUpdateGroup,
		handleActivateGroupAtSlot,
		handleCreateGroup,
		handleDeleteGroup,
		handleRenameGroup,
		handleChangeLayout,
		handleDropToSlot,
		handleDropToGroupSlot,
		handleSwapSlots,
		handleRemoveFromSlot,
		handleRemoveFromGroup,
		handleAddToGroup,
		handleReorderGroup,
		handleCreateGroupFromSessions,
		handleCreateGroupWithSession,
	} = groupActions;

	// Keep focusedSlotIdx in bounds
	useEffect(() => {
		const max = (activeGroup?.slots.length ?? 1) - 1;
		if (focusedSlotIdx > max) {
			setFocusedSlotIdx(0);
		}
	}, [activeGroup?.slots.length, focusedSlotIdx]);

	// Remove archived/deleted sessions from all group slots.
	// Only triggers on session list changes — not on group changes.
	useEffect(() => {
		// Don't prune until we've heard back from the first refresh — otherwise
		// the initial mount (sessions=[], groups=loadGroups()) would drain
		// every slot and persist the empty state, wiping the user's saved
		// groups before sessions ever arrive. Same applies on profile-switch
		// while the new profile's sessions are still in-flight.
		if (loading) {
			return;
		}
		const ids = new Set(sessions.map((s) => s.session_id));
		if (pendingPty) {
			ids.add(pendingPty.tmpId);
		}
		setGroups((prev) => {
			// pruneUnknownSlots returns a referentially-equal result when no
			// slot needed updating, so this is safe on empty `ids` (deletes
			// every populated slot — required when the user clears the last
			// session, otherwise stale ids linger in groups forever).
			const next = pruneUnknownSlots(prev, ids);
			if (next === prev) {
				return prev;
			}
			writeGroups(configDirRef.current, next);
			return next;
		});
	}, [sessions, pendingPty, loading]);

	// useDragDrop refreshes handlersRef each render — passing callbacks directly
	// picks up the latest closures without our own ref indirection.
	const { isDragging: dndActive } = useDragDrop({
		onDropToGroupSlot: handleDropToGroupSlot,
		onAddToGroup: handleAddToGroup,
		onRemoveFromGroup: handleRemoveFromGroup,
		onCreateGroupFromSessions: handleCreateGroupFromSessions,
		onCreateGroupWithSession: handleCreateGroupWithSession,
		onDropToGridSlot: handleDropToSlot,
		onSwapGridSlots: handleSwapSlots,
		onActivateGroupAtSlot: handleActivateGroupAtSlot,
		onReorderGroup: handleReorderGroup,
	});

	const selectSession = useCallback(
		(s: ClaudeSession) => {
			// If session is already in a group, focus that slot
			for (const group of groups) {
				const slotIdx = group.slots.indexOf(s.session_id);
				if (slotIdx >= 0) {
					handleActivateGroupAtSlot(group.id, slotIdx);
					return;
				}
			}
			// Session not in any group — just visually select it
			setActiveGroupId(null);
			removeKey(activeGroupKey(configDirRef.current));
			setFocusedSlotIdx(0);
			setStandaloneSelectedId(s.session_id);
		},
		[groups, handleActivateGroupAtSlot],
	);

	const selectedId = standaloneSelectedId ?? activeGroup?.slots[focusedSlotIdx] ?? null;

	const { windowFocusedRef } = useDockBadge(unreadSessions.size, selectedId, clearUnread);
	useUnreadTracking(activityMap, selectedId, windowFocusedRef, setUnreadSessions);

	// Clear unread when a session is focused (click pane or sidebar)
	useEffect(() => {
		if (selectedId) {
			clearUnread(selectedId);
		}
	}, [selectedId, clearUnread]);

	usePendingRekey(pendingPty, sessions, refresh, setPendingPty, setStandaloneSelectedId);
	usePendingRenameFlush(activityMap, sessions, alivePtys, refresh);

	useKeyboardShortcuts({
		selectedId,
		groups,
		activeGroupId,
		activeProfileId: activeProfile?.id ?? null,
		paletteOpen,
		settingsOpen,
		configDirRef,
		refresh,
		setPaletteOpen,
		setConversationSearchOpen,
		setSettingsOpen,
		setSidebarVisible,
		setNewSessionOpen,
		activateGroup,
		handleDeleteGroup,
	});

	// Global shortcut: Cmd+Shift+N intercepted at OS level by tauri-plugin-global-shortcut
	useEffect(() => {
		let cancelled = false;
		let unlisten: (() => void) | null = null;
		import("@tauri-apps/api/event").then(({ listen }) => {
			if (cancelled) {
				return;
			}
			listen("global-new-session", () => {
				setNewSessionOpen(true);
			}).then((fn) => {
				if (cancelled) {
					fn();
				} else {
					unlisten = fn;
				}
			});
		});
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, []);

	const setAndPersistSidebarWidth = useCallback((next: number) => {
		setSidebarWidth(next);
		writeNumber(StorageKeys.sidebarWidth, next);
	}, []);

	if (loading) {
		return (
			<div
				data-tauri-drag-region
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					height: "100%",
					background: "var(--bg-main)",
					color: "var(--text-very-muted)",
					fontSize: 12,
				}}
			>
				<span style={{ pointerEvents: "none" }}>Loading sessions...</span>
			</div>
		);
	}

	return (
		<div
			style={{
				display: "flex",
				height: "100%",
				background: "var(--bg-main)",
				position: "relative",
			}}
		>
			{/* Window drag bar — always present at top for titlebar overlay */}
			<div
				data-tauri-drag-region
				style={{
					position: "absolute",
					top: 0,
					left: 0,
					right: 0,
					height: 28,
					zIndex: 900,
				}}
			/>
			{sidebarVisible && (
				<Sidebar
					sessions={liveSessions}
					selectedId={selectedId}
					groups={groups}
					activeGroupId={activeGroup?.id ?? null}
					activityMap={activityMap}
					width={sidebarWidth}
					onSelect={selectSession}
					onActivateGroup={activateGroup}
					onActivateGroupAtSlot={handleActivateGroupAtSlot}
					onCreateGroup={handleCreateGroup}
					onDeleteGroup={handleDeleteGroup}
					onRenameGroup={handleRenameGroup}
					onChangeLayout={handleChangeLayout}
					onRemoveFromGroup={handleRemoveFromGroup}
					onAddToGroup={handleAddToGroup}
					onOpenPalette={() => setPaletteOpen(true)}
					onOpenSettings={() => setSettingsOpen(true)}
					onOpenNewSession={() => setNewSessionOpen(true)}
					onRefresh={refresh}
					enabledLayouts={enabledLayouts}
					unreadSessions={unreadSessions}
					onHoverSlot={setHoveredSlotIdx}
					profiles={visibleProfiles}
					activeProfile={activeProfile}
					onSwitchProfile={(id: string) => setActiveProfileId(id)}
					configDir={configDir}
					dndActive={dndActive}
				/>
			)}
			{sidebarVisible && (
				<SidebarResizer
					width={sidebarWidth}
					min={MIN_SIDEBAR_WIDTH}
					max={MAX_SIDEBAR_WIDTH}
					onChange={setAndPersistSidebarWidth}
				/>
			)}
			{standaloneSelectedId ? (
				// `.computing-border` uses `inset: -4px` to render 4px outside its
				// parent. The outer wrapper must NOT set `overflow: hidden` or
				// the snake border gets clipped — push overflow clipping down to
				// an inner div, matching `GridLayout`'s structure.
				<div style={{ flex: 1, position: "relative" }}>
					{activityMap.get(standaloneSelectedId) === "computing" && (
						<div className="computing-border" />
					)}
					<div style={{ position: "relative", overflow: "hidden", height: "100%" }}>
						{standaloneSelectedId === pendingPty?.tmpId ? (
							<TerminalPane ptyId={pendingPty.tmpId} cwd={pendingPty.cwd} configDir={configDir} />
						) : (
							<MainPane
								session={liveSessions.find((s) => s.session_id === standaloneSelectedId) ?? null}
								activityMap={activityMap}
								unreadSessions={unreadSessions}
								focused
								configDir={configDir}
								reloadVersion={reloadVersions[standaloneSelectedId ?? ""] ?? 0}
							/>
						)}
					</div>
				</div>
			) : (
				<GridLayout
					group={activeGroup}
					sessions={liveSessions}
					focusedIdx={focusedSlotIdx}
					hoveredIdx={hoveredSlotIdx}
					onFocus={setFocusedSlotIdx}
					onRemoveFromSlot={handleRemoveFromSlot}
					dndActive={dndActive}
					activityMap={activityMap}
					unreadSessions={unreadSessions}
					configDir={configDir}
					reloadVersions={reloadVersions}
					onUpdateGroup={handleUpdateGroup}
				/>
			)}

			{conversationSearchOpen && (
				<ConversationSearch
					configDir={configDir}
					onClose={() => setConversationSearchOpen(false)}
					onSelect={(sessionId) => {
						setForceShowSessionIds((prev) => {
							const next = new Set(prev);
							next.add(sessionId);
							return next;
						});
						const found = sessions.find((s) => s.session_id === sessionId);
						if (found) {
							selectSession(found);
						} else {
							// Hit may be archived (backend filters those out). Unarchive
							// so it reappears in the next sessions refresh.
							invoke("archive_session", { sessionId, archived: false })
								.then(() => refresh())
								.catch(console.error);
						}
						setConversationSearchOpen(false);
					}}
				/>
			)}

			{paletteOpen && (
				<CommandPalette
					sessions={liveSessions}
					groups={groups}
					onSelect={selectSession}
					onClearEmptyGroups={() => {
						const next = groups.filter((g) => g.slots.some((s) => s !== null));
						persistGroups(next);
					}}
					onDeleteAllGroups={() => persistGroups([])}
					onOpenConversationSearch={() => setConversationSearchOpen(true)}
					onClose={() => setPaletteOpen(false)}
				/>
			)}
			{newSessionOpen && (
				<NewSessionModal
					cwds={sessions.map((s) => s.cwd)}
					onConfirm={handleNewSession}
					onClose={() => setNewSessionOpen(false)}
				/>
			)}
			{settingsOpen && (
				<Settings
					onClose={() => setSettingsOpen(false)}
					enabledLayouts={enabledLayouts}
					onChangeEnabledLayouts={(layouts) => {
						setEnabledLayouts(layouts);
						writeJSON(StorageKeys.enabledLayouts, layouts);
					}}
					profiles={profiles}
					onSaveProfiles={saveProfiles}
					onRefreshProfiles={refreshProfiles}
					hideStaleEnabled={hideStaleEnabled}
					hideStaleMin={hideStaleMin}
					onChangeHideStale={(enabled, min) => {
						setHideStaleEnabled(enabled);
						setHideStaleMin(min);
						writeBool(StorageKeys.hideStaleEnabled, enabled);
						writeNumber(StorageKeys.hideStaleMinMessages, min);
					}}
					hideOldEnabled={hideOldEnabled}
					hideOldDays={hideOldDays}
					onChangeHideOld={(enabled, days) => {
						setHideOldEnabled(enabled);
						setHideOldDays(days);
						writeBool(StorageKeys.hideOldEnabled, enabled);
						writeNumber(StorageKeys.hideOldDays, days);
					}}
					maxSessions={maxSessions}
					onChangeMaxSessions={(n) => {
						setMaxSessions(n);
						writeNumber(StorageKeys.maxSessions, n);
					}}
					aliveSessionCount={aliveSessionCount}
					onReloadActiveSessions={reloadActiveSessions}
				/>
			)}
		</div>
	);
}

export default function App() {
	return (
		<ThemeProvider>
			<AppInner />
		</ThemeProvider>
	);
}
