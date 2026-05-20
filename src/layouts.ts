import type { PaneLayout } from "./types";

export interface LayoutDef {
	cols: number;
	rows: number;
	/**
	 * `[gridColumn, gridRow]` per slot — used by icon previews / pickers via
	 * inline `style={{ gridColumn, gridRow }}`. Slot order matches `g.slots[i]`.
	 */
	cells: Array<[string, string]>;
	/**
	 * `grid-template-areas` rows, row-major. Each cell is a single-letter slot
	 * identifier (`"a"`, `"b"`, …) or `"."` for empty. Used by `GridLayout` to
	 * render the actual pane grid.
	 */
	areas: string[][];
}

export const LAYOUT_DEFS: Record<PaneLayout, LayoutDef> = {
	"1x1": {
		cols: 1,
		rows: 1,
		cells: [["1", "1"]],
		areas: [["a"]],
	},
	"2x1": {
		cols: 2,
		rows: 1,
		cells: [
			["1", "1"],
			["2", "1"],
		],
		areas: [["a", "b"]],
	},
	"1x2": {
		cols: 1,
		rows: 2,
		cells: [
			["1", "1"],
			["1", "2"],
		],
		areas: [["a"], ["b"]],
	},
	"2x2": {
		cols: 2,
		rows: 2,
		cells: [
			["1", "1"],
			["2", "1"],
			["1", "2"],
			["2", "2"],
		],
		areas: [
			["a", "b"],
			["c", "d"],
		],
	},
	"3x1": {
		cols: 3,
		rows: 1,
		cells: [
			["1", "1"],
			["2", "1"],
			["3", "1"],
		],
		areas: [["a", "b", "c"]],
	},
	"1x3": {
		cols: 1,
		rows: 3,
		cells: [
			["1", "1"],
			["1", "2"],
			["1", "3"],
		],
		areas: [["a"], ["b"], ["c"]],
	},
	"3x2": {
		cols: 3,
		rows: 2,
		cells: [
			["1", "1"],
			["2", "1"],
			["3", "1"],
			["1", "2"],
			["2", "2"],
			["3", "2"],
		],
		areas: [
			["a", "b", "c"],
			["d", "e", "f"],
		],
	},
	"2x3": {
		cols: 2,
		rows: 3,
		cells: [
			["1", "1"],
			["2", "1"],
			["1", "2"],
			["2", "2"],
			["1", "3"],
			["2", "3"],
		],
		areas: [
			["a", "b"],
			["c", "d"],
			["e", "f"],
		],
	},
	"2+1": {
		cols: 2,
		rows: 2,
		cells: [
			["1", "1"],
			["2", "1"],
			["1 / 3", "2"],
		],
		areas: [
			["a", "b"],
			["c", "c"],
		],
	},
	"1+2": {
		cols: 2,
		rows: 2,
		cells: [
			["1 / 3", "1"],
			["1", "2"],
			["2", "2"],
		],
		areas: [
			["a", "a"],
			["b", "c"],
		],
	},
	"3+1": {
		cols: 3,
		rows: 2,
		cells: [
			["1", "1"],
			["2", "1"],
			["3", "1"],
			["1 / 4", "2"],
		],
		areas: [
			["a", "b", "c"],
			["d", "d", "d"],
		],
	},
	"1+3": {
		cols: 3,
		rows: 2,
		cells: [
			["1 / 4", "1"],
			["1", "2"],
			["2", "2"],
			["3", "2"],
		],
		areas: [
			["a", "a", "a"],
			["b", "c", "d"],
		],
	},
};
