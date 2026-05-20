import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
	activeGroupKey,
	groupsKey,
	loadGroups,
	readBool,
	readEnum,
	readJSON,
	readNumber,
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
import type { PaneGroup } from "./types";

// jsdom in this vitest version doesn't install window.localStorage, so we
// stub a minimal in-memory implementation. The unit tests exercise pure
// helpers that only need get/set/removeItem semantics.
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
Object.defineProperty(globalThis, "localStorage", {
	value: memLocalStorage,
	configurable: true,
});

beforeEach(() => {
	memStore.clear();
});
afterEach(() => {
	memStore.clear();
});

describe("readString", () => {
	test("returns fallback when key is missing", () => {
		expect(readString("missing", "fallback")).toBe("fallback");
	});
	test("returns stored string", () => {
		writeString("k", "hello");
		expect(readString("k", "fallback")).toBe("hello");
	});
	test('returns empty string when stored value is ""', () => {
		writeString("k", "");
		expect(readString("k", "fallback")).toBe("");
	});
});

describe("readBool", () => {
	test('returns true when stored "true"', () => {
		writeBool("k", true);
		expect(readBool("k", false)).toBe(true);
	});
	test('returns false when stored "false"', () => {
		writeBool("k", false);
		expect(readBool("k", true)).toBe(false);
	});
	test("returns fallback on missing key", () => {
		expect(readBool("missing", true)).toBe(true);
		expect(readBool("missing", false)).toBe(false);
	});
	test("returns fallback on garbage value", () => {
		writeString("k", "yes");
		expect(readBool("k", true)).toBe(true);
	});
});

describe("readPositiveNumber", () => {
	test("returns positive number", () => {
		writeNumber("k", 5);
		expect(readPositiveNumber("k", 50)).toBe(5);
	});
	test("returns fallback on zero", () => {
		writeNumber("k", 0);
		expect(readPositiveNumber("k", 50)).toBe(50);
	});
	test("returns fallback on negative", () => {
		writeNumber("k", -3);
		expect(readPositiveNumber("k", 50)).toBe(50);
	});
	test("returns fallback on missing", () => {
		expect(readPositiveNumber("missing", 50)).toBe(50);
	});
	test("returns fallback on non-numeric", () => {
		writeString("k", "not-a-number");
		expect(readPositiveNumber("k", 50)).toBe(50);
	});
});

describe("readNumber", () => {
	test("returns zero (zero is valid)", () => {
		writeNumber("k", 0);
		expect(readNumber("k", 99)).toBe(0);
	});
	test("returns negative", () => {
		writeNumber("k", -1);
		expect(readNumber("k", 99)).toBe(-1);
	});
	test("returns fallback on missing", () => {
		expect(readNumber("missing", 99)).toBe(99);
	});
	test("returns fallback on Infinity stored as string", () => {
		writeString("k", "Infinity");
		expect(readNumber("k", 99)).toBe(99);
	});
});

describe("readEnum", () => {
	const allowed = ["a", "b", "c"] as const;
	test("returns stored value when allowed", () => {
		writeString("k", "b");
		expect(readEnum("k", allowed, "a")).toBe("b");
	});
	test("returns fallback on missing", () => {
		expect(readEnum("missing", allowed, "a")).toBe("a");
	});
	test("returns fallback on non-allowed", () => {
		writeString("k", "z");
		expect(readEnum("k", allowed, "a")).toBe("a");
	});
});

describe("readJSON", () => {
	const isStringArray = (v: unknown): v is string[] =>
		Array.isArray(v) && v.every((x) => typeof x === "string");
	test("parses and validates", () => {
		writeJSON("k", ["x", "y"]);
		expect(readJSON("k", [], isStringArray)).toEqual(["x", "y"]);
	});
	test("returns fallback on missing", () => {
		expect(readJSON("missing", [], isStringArray)).toEqual([]);
	});
	test("returns fallback on parse error", () => {
		writeString("k", "{not json");
		expect(readJSON("k", [], isStringArray)).toEqual([]);
	});
	test("returns fallback on shape mismatch", () => {
		writeJSON("k", { not: "an array" });
		expect(readJSON("k", [], isStringArray)).toEqual([]);
	});
});

describe("writeNumber NaN/Infinity guard", () => {
	test("silently no-ops on NaN", () => {
		writeString("k", "preset");
		writeNumber("k", Number.NaN);
		expect(localStorage.getItem("k")).toBe("preset");
	});
	test("silently no-ops on Infinity", () => {
		writeNumber("k", Number.POSITIVE_INFINITY);
		expect(localStorage.getItem("k")).toBe(null);
	});
});

describe("removeKey", () => {
	test("removes a key", () => {
		writeString("k", "x");
		removeKey("k");
		expect(localStorage.getItem("k")).toBe(null);
	});
});

describe("groupsKey / activeGroupKey", () => {
	test("returns scoped key for non-empty profile", () => {
		expect(groupsKey("/foo")).toBe("pane-groups:/foo");
		expect(activeGroupKey("/foo")).toBe("active-group-id:/foo");
	});
	test("returns unscoped key for empty profile", () => {
		expect(groupsKey("")).toBe("pane-groups");
		expect(activeGroupKey("")).toBe("active-group-id");
	});
});

describe("loadGroups / writeGroups", () => {
	const sampleGroup: PaneGroup = {
		id: "g1",
		name: "G1",
		layout: "2x1",
		slots: [null, null],
	};

	test("round-trips a group list for a profile", () => {
		writeGroups("/p", [sampleGroup]);
		const loaded = loadGroups("/p");
		expect(loaded).toHaveLength(1);
		expect(loaded[0].id).toBe("g1");
	});

	test("returns empty array on missing key", () => {
		expect(loadGroups("/missing")).toEqual([]);
	});

	test("returns empty array on garbage JSON", () => {
		writeString(groupsKey("/p"), "{garbage");
		expect(loadGroups("/p")).toEqual([]);
	});

	test("returns empty array when stored value is not an array", () => {
		writeJSON(groupsKey("/p"), { not: "an array" });
		expect(loadGroups("/p")).toEqual([]);
	});

	test("falls back to legacy unscoped key when profile has none", () => {
		writeJSON(StorageKeys.paneGroupsLegacy, [sampleGroup]);
		expect(loadGroups("/p")).toHaveLength(1);
	});

	test("does NOT use legacy key when profile path is empty", () => {
		// In the empty-profile case, groupsKey("") is also "pane-groups" —
		// loadGroups reads it directly, so the legacy migration is a no-op.
		writeJSON(StorageKeys.paneGroupsLegacy, [sampleGroup]);
		expect(loadGroups("")).toHaveLength(1);
	});
});
