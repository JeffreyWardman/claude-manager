import type { Theme } from "./themes";

const LIGHT_IDS = new Set([
	"default-light",
	"catppuccin-latte",
	"github-light",
	"gruvbox-light",
	"nord-light",
	"one-light",
	"rose-pine-dawn",
	"solarized-light",
	"tokyo-night-light",
]);

/**
 * Classify a theme as light or dark. Pinned IDs return immediately; otherwise
 * fall back to a brightness heuristic on the main background colour.
 */
export function isLightTheme(t: { id: string; bg: { main: string } }): boolean {
	if (LIGHT_IDS.has(t.id)) {
		return true;
	}
	const hex = t.bg.main.replace("#", "");
	if (hex.length === 6) {
		const r = Number.parseInt(hex.slice(0, 2), 16);
		const g = Number.parseInt(hex.slice(2, 4), 16);
		const b = Number.parseInt(hex.slice(4, 6), 16);
		return (r * 299 + g * 587 + b * 114) / 1000 > 128;
	}
	return false;
}

export interface ThemePair {
	dark?: Theme;
	light?: Theme;
}

/**
 * Group a flat list of themes into light/dark pairs.
 *
 * Pinning order: Claude family first, then "default" family, then everything
 * else alphabetically. Pairs are matched by family name (e.g. "Catppuccin
 * Mocha" ↔ "Catppuccin Latte") with id-suffix fallback.
 */
export function pairThemes(themes: Theme[]): ThemePair[] {
	const dark = themes.filter((t) => !isLightTheme(t));
	const light = themes.filter((t) => isLightTheme(t));
	const pairs: ThemePair[] = [];

	const pinPrefixes = ["claude-", "default-"];
	const pinned = new Set<string>();
	for (const prefix of pinPrefixes) {
		const d = dark.find((t) => t.id.startsWith(prefix));
		const l = light.find((t) => t.id.startsWith(prefix));
		if (d || l) {
			pairs.push({ dark: d, light: l });
			if (d) {
				pinned.add(d.id);
			}
			if (l) {
				pinned.add(l.id);
			}
		}
	}

	const remaining = dark
		.filter((t) => !pinned.has(t.id))
		.sort((a, b) => a.name.localeCompare(b.name));
	const usedLight = new Set([...pinned]);

	for (const d of remaining) {
		const base = d.name.replace(/ Dark$/, "").replace(/ Mocha$/, "");
		const match = light.find(
			(l) =>
				!usedLight.has(l.id) &&
				(l.name.startsWith(base) || l.id.replace("-light", "") === d.id.replace("-dark", "")),
		);
		if (match) {
			usedLight.add(match.id);
		}
		pairs.push({ dark: d, light: match });
	}

	for (const l of light
		.filter((t) => !usedLight.has(t.id))
		.sort((a, b) => a.name.localeCompare(b.name))) {
		pairs.push({ light: l });
	}

	return pairs;
}

/**
 * Subsequence match: returns true when every character of `query` appears in
 * `text` in order (case-insensitive). Used for fuzzy theme-name filtering.
 */
export function fuzzyMatch(text: string, query: string): boolean {
	const lowerText = text.toLowerCase();
	const lowerQuery = query.toLowerCase();
	let qi = 0;
	for (let i = 0; i < lowerText.length && qi < lowerQuery.length; i++) {
		if (lowerText[i] === lowerQuery[qi]) {
			qi++;
		}
	}
	return qi === lowerQuery.length;
}
