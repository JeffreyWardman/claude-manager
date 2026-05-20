import { describe, expect, it } from "vitest";
import { SLOT_COUNTS } from "./groupOps";
import { LAYOUT_DEFS } from "./layouts";
import type { PaneLayout } from "./types";

const LAYOUT_IDS = Object.keys(LAYOUT_DEFS) as PaneLayout[];

describe("LAYOUT_DEFS", () => {
	it("includes every PaneLayout key declared in SLOT_COUNTS", () => {
		expect(new Set(LAYOUT_IDS)).toEqual(new Set(Object.keys(SLOT_COUNTS)));
	});

	it.each(LAYOUT_IDS)("`%s` has cells.length matching SLOT_COUNTS", (id) => {
		expect(LAYOUT_DEFS[id].cells.length).toBe(SLOT_COUNTS[id]);
	});

	it.each(LAYOUT_IDS)("`%s` areas matrix is rectangular with rows.length === rows", (id) => {
		const def = LAYOUT_DEFS[id];
		expect(def.areas.length).toBe(def.rows);
		for (const row of def.areas) {
			expect(row.length).toBe(def.cols);
		}
	});

	it.each(LAYOUT_IDS)("`%s` has unique area letters per slot", (id) => {
		const def = LAYOUT_DEFS[id];
		const letters = new Set<string>();
		for (const row of def.areas) {
			for (const cell of row) {
				if (cell !== ".") {
					letters.add(cell);
				}
			}
		}
		expect(letters.size).toBe(def.cells.length);
	});
});
