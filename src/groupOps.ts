import type { PaneGroup, PaneLayout } from "./types";

export const SLOT_COUNTS: Record<PaneLayout, number> = {
	"1x1": 1,
	"2x1": 2,
	"1x2": 2,
	"2x2": 4,
	"3x1": 3,
	"1x3": 3,
	"3x2": 6,
	"2x3": 6,
	"2+1": 3,
	"1+2": 3,
	"3+1": 4,
	"1+3": 4,
};
export const LAYOUT_ORDER: PaneLayout[] = [
	"1x1",
	"2x1",
	"1x2",
	"2+1",
	"1+2",
	"2x2",
	"3x1",
	"1x3",
	"3+1",
	"1+3",
	"3x2",
	"2x3",
];

/**
 * Drop a session onto a slot of the active group (from grid or sidebar drag).
 *
 * Rules:
 * - Session already in the target group → swap with the target slot (even if occupied)
 * - Session not in target group + target slot empty → add, remove from any source group
 * - Session not in target group + target slot occupied → do nothing
 */
export function dropToGroupSlot(
	groups: PaneGroup[],
	targetGroupId: string,
	slotIdx: number,
	sessionId: string,
): PaneGroup[] {
	const targetGroup = groups.find((g) => g.id === targetGroupId);
	if (!targetGroup) {
		return groups;
	}
	// Guard against out-of-range indices from corrupt localStorage or buggy
	// drag handlers — direct slot writes would extend the array with
	// `undefined` holes that survive the `.filter(s !== null)` trailing
	// cleanup and corrupt downstream consumers.
	if (slotIdx < 0 || slotIdx >= targetGroup.slots.length) {
		return groups;
	}

	const targetSlots = [...targetGroup.slots];
	const existingIdx = targetSlots.indexOf(sessionId);

	if (existingIdx >= 0) {
		[targetSlots[existingIdx], targetSlots[slotIdx]] = [
			targetSlots[slotIdx],
			targetSlots[existingIdx],
		];
	} else if (targetSlots[slotIdx] === null) {
		targetSlots[slotIdx] = sessionId;
	} else {
		return groups;
	}

	const wasAlreadyHere = existingIdx >= 0;
	return groups
		.map((g) => {
			if (g.id === targetGroupId) {
				return { ...g, slots: targetSlots };
			}
			if (wasAlreadyHere) {
				return g;
			}
			const i = g.slots.indexOf(sessionId);
			if (i < 0) {
				return g;
			}
			const slots = [...g.slots];
			slots[i] = null;
			return { ...g, slots };
		})
		.filter((g) => g.slots.some((s) => s !== null));
}

/**
 * Unconditional swap of two slots within the active group (pane-header drag).
 */
export function swapSlots(
	groups: PaneGroup[],
	activeGroupId: string,
	fromIdx: number,
	toIdx: number,
): PaneGroup[] {
	return groups.map((g) => {
		if (g.id !== activeGroupId) {
			return g;
		}
		// Guard against out-of-range indices from corrupt localStorage or buggy
		// drag handlers — otherwise the swap silently extends the array with
		// `undefined` holes that break downstream `slots.some(...)` filters.
		if (fromIdx < 0 || fromIdx >= g.slots.length || toIdx < 0 || toIdx >= g.slots.length) {
			return g;
		}
		const slots = [...g.slots];
		[slots[fromIdx], slots[toIdx]] = [slots[toIdx], slots[fromIdx]];
		return { ...g, slots };
	});
}

/**
 * Remove a session from every group slot it occupies.
 */
export function removeFromGroup(groups: PaneGroup[], sessionId: string): PaneGroup[] {
	return groups
		.map((g) => ({
			...g,
			slots: g.slots.map((s) => (s === sessionId ? null : s)),
		}))
		.filter((g) => g.slots.some((s) => s !== null));
}

/** Every session id placed in a group slot, in group/slot order. */
export function groupedSessionIds(groups: PaneGroup[]): string[] {
	return groups.flatMap((g) => g.slots.filter((s): s is string => s !== null));
}

/**
 * Null out any slot whose session id is not in `validIds`. Used to scrub
 * archived/deleted sessions out of groups when the session list updates.
 * Returns a referentially-equal result if no slot needed updating.
 *
 * Does NOT drop groups whose slots all end up null — a freshly-created empty
 * group is a valid user state. Compacting is the job of `removeFromGroup` /
 * `removeFromSlot`, which run in response to explicit user action.
 */
export function pruneUnknownSlots(groups: PaneGroup[], validIds: ReadonlySet<string>): PaneGroup[] {
	const needsUpdate = groups.some((g) => g.slots.some((s) => s !== null && !validIds.has(s)));
	if (!needsUpdate) {
		return groups;
	}
	return groups.map((g) => ({
		...g,
		slots: g.slots.map((s) => (s && validIds.has(s) ? s : null)),
	}));
}

/**
 * Add a session to the first empty slot in a group.
 * If the session is already in this group, does nothing.
 * If the group is full, expands to the next enabled layout with more slots.
 * Removes the session from any other group it was in.
 */
export function addToGroup(
	groups: PaneGroup[],
	groupId: string,
	sessionId: string,
	enabledLayouts?: PaneLayout[],
): PaneGroup[] {
	const targetGroup = groups.find((g) => g.id === groupId);
	if (!targetGroup) {
		return groups;
	}
	if (targetGroup.slots.includes(sessionId)) {
		return groups;
	}

	let firstEmpty = targetGroup.slots.indexOf(null);

	if (firstEmpty < 0 && enabledLayouts) {
		const currentSlots = SLOT_COUNTS[targetGroup.layout];
		const nextLayout = LAYOUT_ORDER.find(
			(l) => enabledLayouts.includes(l) && SLOT_COUNTS[l] > currentSlots,
		);
		if (nextLayout) {
			const newCount = SLOT_COUNTS[nextLayout];
			const expanded = Array.from({ length: newCount }, (_, i) => targetGroup.slots[i] ?? null);
			groups = groups.map((g) =>
				g.id === groupId ? { ...g, layout: nextLayout, slots: expanded } : g,
			);
			firstEmpty = expanded.indexOf(null);
		}
	}

	if (firstEmpty < 0) {
		return groups;
	}

	return dropToGroupSlot(groups, groupId, firstEmpty, sessionId);
}

/**
 * Null a specific slot index in the active group.
 */
export function removeFromSlot(
	groups: PaneGroup[],
	activeGroupId: string,
	slotIdx: number,
): PaneGroup[] {
	return groups
		.map((g) => {
			if (g.id !== activeGroupId) {
				return g;
			}
			// Same bounds guard as swapSlots/dropToGroupSlot.
			if (slotIdx < 0 || slotIdx >= g.slots.length) {
				return g;
			}
			const slots = [...g.slots];
			slots[slotIdx] = null;
			return { ...g, slots };
		})
		.filter((g) => g.slots.some((s) => s !== null));
}
