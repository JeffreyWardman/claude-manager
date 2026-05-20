import { useCallback } from "react";
import {
	addToGroup,
	dropToGroupSlot,
	removeFromGroup,
	removeFromSlot,
	SLOT_COUNTS,
	swapSlots,
} from "../groupOps";
import { activeGroupKey, removeKey, writeString } from "../storage";
import type { PaneGroup, PaneLayout } from "../types";

function genId() {
	return crypto.randomUUID().slice(0, 8);
}

export interface UseGroupActionsArgs {
	persistGroups: (updater: (prev: PaneGroup[]) => PaneGroup[]) => void;
	activateGroup: (id: string) => void;
	activeGroupIdRef: React.RefObject<string | null>;
	configDirRef: React.RefObject<string>;
	enabledLayouts: PaneLayout[];
	setActiveGroupId: React.Dispatch<React.SetStateAction<string | null>>;
	setStandaloneSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
	setFocusedSlotIdx: React.Dispatch<React.SetStateAction<number>>;
}

export interface GroupActions {
	handleUpdateGroup: (groupId: string, updater: (g: PaneGroup) => PaneGroup) => void;
	handleActivateGroupAtSlot: (groupId: string, slotIdx: number) => void;
	handleCreateGroup: () => void;
	handleDeleteGroup: (id: string) => void;
	handleRenameGroup: (id: string, name: string) => void;
	handleChangeLayout: (id: string, layout: PaneLayout) => void;
	handleDropToSlot: (slotIdx: number, sessionId: string) => void;
	handleDropToGroupSlot: (groupId: string, slotIdx: number, sessionId: string) => void;
	handleSwapSlots: (fromIdx: number, toIdx: number) => void;
	handleRemoveFromSlot: (slotIdx: number) => void;
	handleRemoveFromGroup: (sessionId: string) => void;
	handleAddToGroup: (groupId: string, sessionId: string) => void;
	handleReorderGroup: (fromId: string, toId: string, above: boolean) => void;
	handleCreateGroupFromSessions: (sessionIdA: string, sessionIdB: string) => void;
	handleCreateGroupWithSession: (sessionId: string) => void;
}

/**
 * Bundles the 14 group-state mutation callbacks that App.tsx used to declare
 * inline. All share `persistGroups`/`activateGroup` and most read from
 * `activeGroupIdRef` or `configDirRef` — extracting them keeps App.tsx the
 * orchestrator instead of the implementer.
 */
export function useGroupActions(args: UseGroupActionsArgs): GroupActions {
	const {
		persistGroups,
		activateGroup,
		activeGroupIdRef,
		configDirRef,
		enabledLayouts,
		setActiveGroupId,
		setStandaloneSelectedId,
		setFocusedSlotIdx,
	} = args;

	const handleUpdateGroup = useCallback(
		(groupId: string, updater: (g: PaneGroup) => PaneGroup) => {
			persistGroups((prev) => prev.map((g) => (g.id === groupId ? updater(g) : g)));
		},
		[persistGroups],
	);

	const handleActivateGroupAtSlot = useCallback(
		(groupId: string, slotIdx: number) => {
			setActiveGroupId(groupId);
			writeString(activeGroupKey(configDirRef.current), groupId);
			setStandaloneSelectedId(null);
			setFocusedSlotIdx(slotIdx);
		},
		[configDirRef, setActiveGroupId, setFocusedSlotIdx, setStandaloneSelectedId],
	);

	/**
	 * Shared helper for the three "create a new group" entry points
	 * (empty / from two existing sessions / with one existing session).
	 * Generates the id, scrubs any sessions from existing groups via `scrub`,
	 * appends the new group, then activates it.
	 */
	const appendGroup = useCallback(
		(slots: (string | null)[], scrub: (groups: PaneGroup[]) => PaneGroup[] = (g) => g) => {
			const id = genId();
			persistGroups((prev) => {
				const cleaned = scrub(prev);
				return [
					...cleaned,
					{
						id,
						name: `Group ${cleaned.length + 1}`,
						layout: "2x1" satisfies PaneLayout,
						slots,
					},
				];
			});
			activateGroup(id);
		},
		[persistGroups, activateGroup],
	);

	const handleCreateGroup = useCallback(() => appendGroup([null, null]), [appendGroup]);

	const handleDeleteGroup = useCallback(
		(id: string) => {
			persistGroups((prev) => prev.filter((g) => g.id !== id));
			setActiveGroupId((prevActive) => {
				if (prevActive !== id) {
					return prevActive;
				}
				removeKey(activeGroupKey(configDirRef.current));
				return null;
			});
		},
		[persistGroups, configDirRef, setActiveGroupId],
	);

	const handleRenameGroup = useCallback(
		(id: string, name: string) => {
			persistGroups((prev) => prev.map((g) => (g.id === id ? { ...g, name } : g)));
		},
		[persistGroups],
	);

	const handleChangeLayout = useCallback(
		(id: string, layout: PaneLayout) => {
			const count = SLOT_COUNTS[layout];
			persistGroups((prev) =>
				prev.map((g) => {
					if (g.id !== id) {
						return g;
					}
					const slots = Array.from({ length: count }, (_, i) => g.slots[i] ?? null);
					return { ...g, layout, slots };
				}),
			);
			activateGroup(id);
		},
		[activateGroup, persistGroups],
	);

	const handleDropToSlot = useCallback(
		(slotIdx: number, sessionId: string) => {
			persistGroups((prev) => {
				const activeGrp = prev.find((g) => g.id === activeGroupIdRef.current);
				if (!activeGrp) {
					return prev;
				}
				return dropToGroupSlot(prev, activeGrp.id, slotIdx, sessionId);
			});
		},
		[persistGroups, activeGroupIdRef],
	);

	const handleDropToGroupSlot = useCallback(
		(groupId: string, slotIdx: number, sessionId: string) => {
			persistGroups((prev) => dropToGroupSlot(prev, groupId, slotIdx, sessionId));
		},
		[persistGroups],
	);

	const handleSwapSlots = useCallback(
		(fromIdx: number, toIdx: number) => {
			persistGroups((prev) => {
				const activeGrp = prev.find((g) => g.id === activeGroupIdRef.current);
				if (!activeGrp) {
					return prev;
				}
				return swapSlots(prev, activeGrp.id, fromIdx, toIdx);
			});
		},
		[persistGroups, activeGroupIdRef],
	);

	const handleRemoveFromSlot = useCallback(
		(slotIdx: number) => {
			persistGroups((prev) => {
				const activeGrp = prev.find((g) => g.id === activeGroupIdRef.current);
				if (!activeGrp) {
					return prev;
				}
				return removeFromSlot(prev, activeGrp.id, slotIdx);
			});
		},
		[persistGroups, activeGroupIdRef],
	);

	const handleRemoveFromGroup = useCallback(
		(sessionId: string) => {
			persistGroups((prev) => removeFromGroup(prev, sessionId));
		},
		[persistGroups],
	);

	const handleAddToGroup = useCallback(
		(groupId: string, sessionId: string) => {
			persistGroups((prev) => addToGroup(prev, groupId, sessionId, enabledLayouts));
		},
		[enabledLayouts, persistGroups],
	);

	const handleReorderGroup = useCallback(
		(fromId: string, toId: string, above: boolean) => {
			persistGroups((prev) => {
				const fromIdx = prev.findIndex((g) => g.id === fromId);
				const toIdx = prev.findIndex((g) => g.id === toId);
				if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) {
					return prev;
				}
				const next = [...prev];
				const [moved] = next.splice(fromIdx, 1);
				const insertIdx = above
					? next.findIndex((g) => g.id === toId)
					: next.findIndex((g) => g.id === toId) + 1;
				next.splice(insertIdx < 0 ? next.length : insertIdx, 0, moved);
				return next;
			});
		},
		[persistGroups],
	);

	const handleCreateGroupFromSessions = useCallback(
		(sessionIdA: string, sessionIdB: string) => {
			// Defense-in-depth: `useDragDrop` already filters self-drops, but a
			// future caller (or a buggy data-attribute) reaching this with the
			// same id twice would create a group with `[a, a]`, which downstream
			// `indexOf` treats as ambiguous.
			if (sessionIdA === sessionIdB) {
				return;
			}
			// Scrub both ids so they don't appear in two slots simultaneously.
			appendGroup([sessionIdA, sessionIdB], (g) =>
				removeFromGroup(removeFromGroup(g, sessionIdA), sessionIdB),
			);
		},
		[appendGroup],
	);

	const handleCreateGroupWithSession = useCallback(
		(sessionId: string) => appendGroup([sessionId, null], (g) => removeFromGroup(g, sessionId)),
		[appendGroup],
	);

	return {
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
	};
}
