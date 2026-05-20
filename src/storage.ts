import type { PaneGroup } from "./types";

/**
 * Central registry of every `localStorage` key the app reads or writes.
 *
 * Keep this file the only authority for the key strings; call sites pass the
 * constant. Adding `as const` makes each entry a literal type so misspellings
 * are caught at compile time.
 */
export const StorageKeys = {
	// Layout / window
	sidebarVisible: "sidebar-visible",
	sidebarCollapsed: "sidebar-collapsed",
	sidebarWidth: "sidebar-width",
	sidebarSortMode: "sidebar-sort-mode",
	sidebarGroupMode: "sidebar-group-mode",
	sidebarStatusFilter: "sidebar-status-filter",
	enabledLayouts: "enabled-layouts",

	// Preferences
	skipPermissions: "skip-permissions",
	defaultShell: "default-shell",
	ignorePatterns: "ignore-patterns",
	maxSessions: "max-sessions",
	maxOfflineSessionsLegacy: "max-offline-sessions",
	hideStaleEnabled: "hide-stale-enabled",
	hideStaleMinMessages: "hide-stale-min-messages",
	hideOldEnabled: "hide-old-enabled",
	hideOldDays: "hide-old-days",

	// Notifications
	notifSoundEnabled: "notif-sound-enabled",
	notifSoundPath: "notif-sound-path",

	// Theme
	theme: "cm-theme",
	themeBgMain: "cm-bg-main",
	themeBgSidebar: "cm-bg-sidebar",

	// Legacy unscoped key (migration source only)
	paneGroupsLegacy: "pane-groups",
} as const;

/** Per-profile key for pane-groups state. */
export function groupsKey(profilePath: string): string {
	return profilePath ? `pane-groups:${profilePath}` : "pane-groups";
}

/** Per-profile key for the active-group selection. */
export function activeGroupKey(profilePath: string): string {
	return profilePath ? `active-group-id:${profilePath}` : "active-group-id";
}

/** Read a string value, returning `fallback` when missing. */
export function readString(key: string, fallback: string): string {
	return localStorage.getItem(key) ?? fallback;
}

/** Read a boolean stored as "true"/"false"; defaults to `fallback`. */
export function readBool(key: string, fallback: boolean): boolean {
	const raw = localStorage.getItem(key);
	if (raw === "true") {
		return true;
	}
	if (raw === "false") {
		return false;
	}
	return fallback;
}

/** Read a finite positive number; defaults to `fallback` on missing/invalid. */
export function readPositiveNumber(key: string, fallback: number): number {
	const stored = localStorage.getItem(key);
	if (stored === null) {
		return fallback;
	}
	const raw = Number(stored);
	return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/** Read a finite number (zero allowed); defaults to `fallback` on missing/invalid. */
export function readNumber(key: string, fallback: number): number {
	const stored = localStorage.getItem(key);
	if (stored === null) {
		return fallback;
	}
	const raw = Number(stored);
	return Number.isFinite(raw) ? raw : fallback;
}

/**
 * Read a value constrained to a closed set of strings. Returns `fallback` if
 * the stored value is not one of the allowed members. Cheap alternative to
 * full schema validation for the many "enum-as-string" preferences.
 */
export function readEnum<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
	const raw = localStorage.getItem(key);
	return (allowed as readonly string[]).includes(raw ?? "") ? (raw as T) : fallback;
}

/**
 * Read a JSON-encoded value, returning `fallback` on missing/parse-error or
 * when `validate` rejects it. The validator lets callers narrow `unknown` to
 * a specific shape; pass `() => true` to skip validation.
 */
export function readJSON<T>(key: string, fallback: T, validate: (v: unknown) => v is T): T {
	const raw = localStorage.getItem(key);
	if (raw === null) {
		return fallback;
	}
	try {
		const parsed: unknown = JSON.parse(raw);
		return validate(parsed) ? parsed : fallback;
	} catch {
		return fallback;
	}
}

/** Write a string (or stringifiable) value. */
export function writeString(key: string, value: string): void {
	localStorage.setItem(key, value);
}

/** Write a boolean as "true"/"false". */
export function writeBool(key: string, value: boolean): void {
	localStorage.setItem(key, String(value));
}

/** Write a finite number as its string form; silently no-ops on NaN/Infinity. */
export function writeNumber(key: string, value: number): void {
	if (!Number.isFinite(value)) {
		return;
	}
	localStorage.setItem(key, String(value));
}

/** Write a JSON-encoded value. */
export function writeJSON(key: string, value: unknown): void {
	localStorage.setItem(key, JSON.stringify(value));
}

/** Remove a key. */
export function removeKey(key: string): void {
	localStorage.removeItem(key);
}

/**
 * Load the pane-groups state for a profile. Falls back to the legacy unscoped
 * key on first read so existing users don't lose their layout when profiles
 * were introduced.
 */
export function loadGroups(profilePath: string): PaneGroup[] {
	const isArray = (v: unknown): v is PaneGroup[] => Array.isArray(v);
	const groups = readJSON<PaneGroup[]>(groupsKey(profilePath), [], isArray);
	if (groups.length === 0 && profilePath) {
		// One-time migration from the pre-profile unscoped key.
		return readJSON<PaneGroup[]>(StorageKeys.paneGroupsLegacy, [], isArray);
	}
	return groups;
}

/** Persist the pane-groups state for a profile. */
export function writeGroups(profilePath: string, groups: PaneGroup[]): void {
	writeJSON(groupsKey(profilePath), groups);
}
