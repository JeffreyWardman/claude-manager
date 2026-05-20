import { describe, expect, it } from "vitest";
import type { Theme } from "./themes";
import { fuzzyMatch, isLightTheme, pairThemes } from "./themeUtils";

const baseTheme = (id: string, name: string, mainBg: string): Theme => ({
	id,
	name,
	bg: { sidebar: "#000000", main: mainBg },
	border: "#ffffff",
	text: { primary: "#000000", secondary: "#000000", muted: "#000000", veryMuted: "#000000" },
	item: { selected: "#000000", hover: "#000000" },
	accent: "#000000",
	terminal: {},
});

describe("isLightTheme", () => {
	it("returns true for ids in the pinned light list", () => {
		expect(isLightTheme({ id: "catppuccin-latte", bg: { main: "#000000" } })).toBe(true);
		expect(isLightTheme({ id: "github-light", bg: { main: "#000000" } })).toBe(true);
	});

	it("falls back to brightness heuristic for custom ids", () => {
		expect(isLightTheme({ id: "custom-1", bg: { main: "#ffffff" } })).toBe(true);
		expect(isLightTheme({ id: "custom-2", bg: { main: "#000000" } })).toBe(false);
	});

	it("returns false for malformed hex", () => {
		expect(isLightTheme({ id: "weird", bg: { main: "rgb(255,255,255)" } })).toBe(false);
		expect(isLightTheme({ id: "weird", bg: { main: "#abc" } })).toBe(false);
	});

	it("accepts hex with or without #", () => {
		expect(isLightTheme({ id: "x", bg: { main: "ffffff" } })).toBe(true);
	});
});

describe("pairThemes", () => {
	it("returns an empty array for no themes", () => {
		expect(pairThemes([])).toEqual([]);
	});

	it("pins claude- and default- families first", () => {
		const themes = [
			baseTheme("solarized-dark", "Solarized Dark", "#000000"),
			baseTheme("claude-light", "Claude Light", "#ffffff"),
			baseTheme("claude-dark", "Claude Dark", "#000000"),
			baseTheme("default-dark", "Default Dark", "#000000"),
			baseTheme("default-light", "Default Light", "#ffffff"),
		];
		const result = pairThemes(themes);
		expect(result[0].dark?.id).toBe("claude-dark");
		expect(result[0].light?.id).toBe("claude-light");
		expect(result[1].dark?.id).toBe("default-dark");
		expect(result[1].light?.id).toBe("default-light");
	});

	it("pairs themes by name suffix", () => {
		const themes = [
			baseTheme("catppuccin-mocha", "Catppuccin Mocha", "#000000"),
			baseTheme("catppuccin-latte", "Catppuccin Latte", "#ffffff"),
		];
		const result = pairThemes(themes);
		expect(result.length).toBe(1);
		expect(result[0].dark?.id).toBe("catppuccin-mocha");
		expect(result[0].light?.id).toBe("catppuccin-latte");
	});

	it("falls back to id-suffix matching", () => {
		const themes = [
			baseTheme("solarized-dark", "Solarized", "#000000"),
			baseTheme("solarized-light", "Solarized", "#ffffff"),
		];
		const result = pairThemes(themes);
		expect(result[0].dark?.id).toBe("solarized-dark");
		expect(result[0].light?.id).toBe("solarized-light");
	});

	it("leaves unmatched dark themes alone", () => {
		const themes = [baseTheme("orphan-dark", "Orphan", "#000000")];
		const result = pairThemes(themes);
		expect(result).toEqual([{ dark: themes[0], light: undefined }]);
	});

	it("appends unmatched light themes at the end alphabetically", () => {
		const themes = [
			baseTheme("custom-z-light", "Z Light", "#ffffff"),
			baseTheme("custom-a-light", "A Light", "#ffffff"),
		];
		const result = pairThemes(themes);
		expect(result.map((p) => p.light?.id)).toEqual(["custom-a-light", "custom-z-light"]);
		expect(result.every((p) => !p.dark)).toBe(true);
	});

	it("sorts unpinned dark themes alphabetically", () => {
		const themes = [
			baseTheme("zebra-dark", "Zebra Dark", "#000000"),
			baseTheme("apple-dark", "Apple Dark", "#000000"),
		];
		const result = pairThemes(themes);
		expect(result.map((p) => p.dark?.id)).toEqual(["apple-dark", "zebra-dark"]);
	});
});

describe("fuzzyMatch", () => {
	it("matches a contiguous substring", () => {
		expect(fuzzyMatch("hello world", "hello")).toBe(true);
	});

	it("matches a non-contiguous subsequence", () => {
		expect(fuzzyMatch("hello world", "hlwd")).toBe(true);
	});

	it("is case-insensitive on the text side", () => {
		expect(fuzzyMatch("Hello", "hello")).toBe(true);
	});

	it("returns false when characters are out of order", () => {
		expect(fuzzyMatch("abc", "cba")).toBe(false);
	});

	it("returns true for empty query", () => {
		expect(fuzzyMatch("anything", "")).toBe(true);
	});

	it("returns false when query exceeds text", () => {
		expect(fuzzyMatch("ab", "abc")).toBe(false);
	});
});
