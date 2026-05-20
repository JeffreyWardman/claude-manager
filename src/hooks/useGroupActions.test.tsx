import { act, renderHook } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { PaneGroup, PaneLayout } from "../types";
import { useGroupActions } from "./useGroupActions";

// jsdom in this vitest doesn't auto-install localStorage; the hook touches
// activeGroupKey via removeKey/writeString in storage.ts. Provide a stub.
const memStore = new Map<string, string>();
const memLocalStorage = {
	getItem: (k: string) => memStore.get(k) ?? null,
	setItem: (k: string, v: string) => {
		memStore.set(k, String(v));
	},
	removeItem: (k: string) => {
		memStore.delete(k);
	},
	clear: () => memStore.clear(),
	get length() {
		return memStore.size;
	},
	key: (i: number) => Array.from(memStore.keys())[i] ?? null,
};
Object.defineProperty(globalThis, "localStorage", { value: memLocalStorage, configurable: true });

beforeEach(() => {
	memStore.clear();
});
afterEach(() => {
	memStore.clear();
});

function makeGroup(id: string, slots: (string | null)[], layout: PaneLayout = "2x1"): PaneGroup {
	return { id, name: `Group ${id}`, layout, slots };
}

// Wrapper that exposes the groups state alongside the actions for assertions.
function setupHook(
	initialGroups: PaneGroup[] = [],
	initialActiveGroupId: string | null = null,
	enabledLayouts: PaneLayout[] = ["1x1", "2x1", "2x2"],
) {
	const persistSpy = vi.fn();
	const activateSpy = vi.fn();
	return renderHook(() => {
		const [groups, setGroups] = useState<PaneGroup[]>(initialGroups);
		const [activeGroupId, setActiveGroupId] = useState<string | null>(initialActiveGroupId);
		const [, setStandaloneSelectedId] = useState<string | null>(null);
		const [, setFocusedSlotIdx] = useState(0);
		const activeGroupIdRef = useRef(activeGroupId);
		activeGroupIdRef.current = activeGroupId;
		const configDirRef = useRef("/p");
		const persistGroups = (updater: (prev: PaneGroup[]) => PaneGroup[]) => {
			setGroups((prev) => {
				const next = updater(prev);
				persistSpy(next);
				return next;
			});
		};
		const activateGroup = (id: string) => {
			activateSpy(id);
			setActiveGroupId(id);
		};
		const actions = useGroupActions({
			persistGroups,
			activateGroup,
			activeGroupIdRef,
			configDirRef,
			enabledLayouts,
			setActiveGroupId,
			setStandaloneSelectedId,
			setFocusedSlotIdx,
		});
		return { actions, groups, activeGroupId, persistSpy, activateSpy };
	});
}

describe("useGroupActions — handleCreateGroup", () => {
	test("appends a new 2x1 group and activates it", () => {
		const { result } = setupHook();
		act(() => result.current.actions.handleCreateGroup());
		expect(result.current.groups).toHaveLength(1);
		expect(result.current.groups[0].layout).toBe("2x1");
		expect(result.current.groups[0].slots).toEqual([null, null]);
		expect(result.current.groups[0].name).toBe("Group 1");
		expect(result.current.activateSpy).toHaveBeenCalledWith(result.current.groups[0].id);
	});

	test("name counter reflects existing group count", () => {
		const { result } = setupHook([makeGroup("a", [null, null])]);
		act(() => result.current.actions.handleCreateGroup());
		expect(result.current.groups[1].name).toBe("Group 2");
	});
});

describe("useGroupActions — handleDeleteGroup", () => {
	test("removes group; clears activeGroupId when it matched", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null]), makeGroup("b", ["s2", null])], "a");
		act(() => result.current.actions.handleDeleteGroup("a"));
		expect(result.current.groups.map((g) => g.id)).toEqual(["b"]);
		expect(result.current.activeGroupId).toBeNull();
	});

	test("leaves activeGroupId alone when a different group was active", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null]), makeGroup("b", ["s2", null])], "b");
		act(() => result.current.actions.handleDeleteGroup("a"));
		expect(result.current.activeGroupId).toBe("b");
	});
});

describe("useGroupActions — handleCreateGroupFromSessions", () => {
	test("scrubs both sessions from prior groups before creating the new one", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null]), makeGroup("b", ["s2", null])]);
		act(() => result.current.actions.handleCreateGroupFromSessions("s1", "s2"));
		// After scrubbing, both a and b should be pruned (now all-null) and a new
		// group containing [s1, s2] appended.
		const ids = result.current.groups.map((g) => g.slots);
		expect(ids).toContainEqual(["s1", "s2"]);
		// Source groups removed (filter empties out of removeFromGroup).
		expect(result.current.groups.find((g) => g.id === "a")).toBeUndefined();
		expect(result.current.groups.find((g) => g.id === "b")).toBeUndefined();
	});

	test("self-drop (same id twice) is a no-op — does not create a duplicate-slot group", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null])]);
		const before = result.current.groups.length;
		act(() => result.current.actions.handleCreateGroupFromSessions("s1", "s1"));
		expect(result.current.groups.length).toBe(before);
		// Original group untouched.
		expect(result.current.groups[0].slots).toEqual(["s1", null]);
	});
});

describe("useGroupActions — handleCreateGroupWithSession", () => {
	test("creates [session, null] and removes from prior group", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null])]);
		act(() => result.current.actions.handleCreateGroupWithSession("s1"));
		// Source group emptied → removed; new group has [s1, null].
		const slots = result.current.groups.map((g) => g.slots);
		expect(slots).toContainEqual(["s1", null]);
		expect(result.current.groups.find((g) => g.id === "a")).toBeUndefined();
	});
});

describe("useGroupActions — handleReorderGroup", () => {
	test("moves group above another", () => {
		const { result } = setupHook([
			makeGroup("a", ["s1", null]),
			makeGroup("b", ["s2", null]),
			makeGroup("c", ["s3", null]),
		]);
		act(() => result.current.actions.handleReorderGroup("c", "a", true));
		expect(result.current.groups.map((g) => g.id)).toEqual(["c", "a", "b"]);
	});

	test("moves group below another", () => {
		const { result } = setupHook([
			makeGroup("a", ["s1", null]),
			makeGroup("b", ["s2", null]),
			makeGroup("c", ["s3", null]),
		]);
		act(() => result.current.actions.handleReorderGroup("a", "c", false));
		expect(result.current.groups.map((g) => g.id)).toEqual(["b", "c", "a"]);
	});

	test("no-op when from === to", () => {
		const initial = [makeGroup("a", [null, null]), makeGroup("b", [null, null])];
		const { result } = setupHook(initial);
		act(() => result.current.actions.handleReorderGroup("a", "a", true));
		expect(result.current.groups.map((g) => g.id)).toEqual(["a", "b"]);
	});
});

describe("useGroupActions — handleRenameGroup", () => {
	test("renames target group only", () => {
		const { result } = setupHook([makeGroup("a", [null, null]), makeGroup("b", [null, null])]);
		act(() => result.current.actions.handleRenameGroup("a", "Renamed"));
		expect(result.current.groups.find((g) => g.id === "a")?.name).toBe("Renamed");
		expect(result.current.groups.find((g) => g.id === "b")?.name).toBe("Group b");
	});
});

describe("useGroupActions — handleChangeLayout", () => {
	test("resizes slots to the new layout and activates", () => {
		const { result } = setupHook([makeGroup("a", ["s1", "s2"], "2x1")]);
		act(() => result.current.actions.handleChangeLayout("a", "2x2"));
		const g = result.current.groups[0];
		expect(g.layout).toBe("2x2");
		expect(g.slots).toEqual(["s1", "s2", null, null]);
		expect(result.current.activateSpy).toHaveBeenCalledWith("a");
	});

	test("preserves existing slots when shrinking", () => {
		const { result } = setupHook([makeGroup("a", ["s1", "s2", "s3", "s4"], "2x2")]);
		act(() => result.current.actions.handleChangeLayout("a", "2x1"));
		expect(result.current.groups[0].slots).toEqual(["s1", "s2"]);
	});
});

describe("useGroupActions — handleRemoveFromGroup", () => {
	test("removes session from every group it occupies", () => {
		const { result } = setupHook([
			makeGroup("a", ["s1", "s2"]),
			makeGroup("b", ["s1", null]), // duplicate (shouldn't happen, but tested)
		]);
		act(() => result.current.actions.handleRemoveFromGroup("s1"));
		expect(result.current.groups.find((g) => g.id === "a")?.slots).toEqual([null, "s2"]);
		// b became all-null → pruned.
		expect(result.current.groups.find((g) => g.id === "b")).toBeUndefined();
	});
});

describe("useGroupActions — handleUpdateGroup", () => {
	test("applies updater fn to the matching group only", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null]), makeGroup("b", ["s2", null])]);
		act(() => result.current.actions.handleUpdateGroup("a", (g) => ({ ...g, name: "Updated" })));
		expect(result.current.groups.find((g) => g.id === "a")?.name).toBe("Updated");
		expect(result.current.groups.find((g) => g.id === "b")?.name).toBe("Group b");
	});
});

describe("useGroupActions — handleActivateGroupAtSlot", () => {
	test("sets active group id and persists to localStorage", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null])]);
		act(() => result.current.actions.handleActivateGroupAtSlot("a", 0));
		expect(result.current.activeGroupId).toBe("a");
		expect(memStore.get("active-group-id:/p")).toBe("a");
	});
});

describe("useGroupActions — handleDropToSlot", () => {
	test("drops session into the active group's slot", () => {
		const { result } = setupHook([makeGroup("a", [null, null])], "a");
		act(() => result.current.actions.handleDropToSlot(1, "sess-x"));
		expect(result.current.groups[0].slots).toEqual([null, "sess-x"]);
	});

	test("no-op when no group is active", () => {
		const { result } = setupHook([makeGroup("a", [null, null])], null);
		act(() => result.current.actions.handleDropToSlot(0, "sess-x"));
		expect(result.current.groups[0].slots).toEqual([null, null]);
	});
});

describe("useGroupActions — handleDropToGroupSlot", () => {
	test("drops session into the specified group/slot", () => {
		const { result } = setupHook([makeGroup("a", ["sx", null]), makeGroup("b", [null, null])]);
		act(() => result.current.actions.handleDropToGroupSlot("b", 0, "sess-y"));
		expect(result.current.groups.find((g) => g.id === "b")?.slots).toEqual(["sess-y", null]);
	});
});

describe("useGroupActions — handleSwapSlots", () => {
	test("swaps two slots in the active group", () => {
		const { result } = setupHook([makeGroup("a", ["s1", "s2"])], "a");
		act(() => result.current.actions.handleSwapSlots(0, 1));
		expect(result.current.groups[0].slots).toEqual(["s2", "s1"]);
	});

	test("no-op when no group is active", () => {
		const { result } = setupHook([makeGroup("a", ["s1", "s2"])], null);
		act(() => result.current.actions.handleSwapSlots(0, 1));
		expect(result.current.groups[0].slots).toEqual(["s1", "s2"]);
	});
});

describe("useGroupActions — handleRemoveFromSlot", () => {
	test("removes the session at the indexed slot of the active group", () => {
		const { result } = setupHook([makeGroup("a", ["s1", "s2"])], "a");
		act(() => result.current.actions.handleRemoveFromSlot(0));
		expect(result.current.groups[0].slots).toEqual([null, "s2"]);
	});

	test("no-op when no group is active", () => {
		const { result } = setupHook([makeGroup("a", ["s1", "s2"])], null);
		act(() => result.current.actions.handleRemoveFromSlot(0));
		expect(result.current.groups[0].slots).toEqual(["s1", "s2"]);
	});
});

describe("useGroupActions — handleAddToGroup", () => {
	test("adds session to the next free slot in the group", () => {
		const { result } = setupHook([makeGroup("a", ["s1", null])]);
		act(() => result.current.actions.handleAddToGroup("a", "s2"));
		expect(result.current.groups[0].slots).toEqual(["s1", "s2"]);
	});
});
