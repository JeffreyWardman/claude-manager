import { useState } from "react";
import { Code, Kbd, P, Table } from "./docElements";
import { SectionNav } from "./SectionNav";

export type GuideSection =
	| "filtering"
	| "activity"
	| "actions"
	| "ignore"
	| "groups"
	| "multiwindow"
	| "multiprofile"
	| "themes";

const GUIDE_ITEMS: { key: GuideSection; label: string }[] = [
	{ key: "filtering", label: "Search & Filter" },
	{ key: "activity", label: "Activity" },
	{ key: "actions", label: "Actions" },
	{ key: "ignore", label: "Filters" },
	{ key: "groups", label: "Groups" },
	{ key: "multiwindow", label: "Multi-window" },
	{ key: "multiprofile", label: "Multi-profile" },
	{ key: "themes", label: "Themes" },
];

export function GuideTab() {
	const [section, setSection] = useState<GuideSection>("filtering");
	return (
		<div style={{ display: "flex", flex: 1, minHeight: 0 }}>
			<SectionNav items={GUIDE_ITEMS} active={section} onSelect={setSection} />
			<div
				style={{
					flex: 1,
					overflowY: "auto",
					padding: 16,
					color: "var(--text-secondary)",
					fontSize: 12,
					lineHeight: 1.7,
				}}
			>
				{section === "filtering" && <FilteringGuide />}
				{section === "activity" && <ActivityGuide />}
				{section === "actions" && <ActionsGuide />}
				{section === "ignore" && <IgnoreGuide />}
				{section === "groups" && <GroupsGuide />}
				{section === "multiwindow" && <MultiwindowGuide />}
				{section === "multiprofile" && <MultiprofileGuide />}
				{section === "themes" && <ThemesGuide />}
			</div>
		</div>
	);
}

function FilteringGuide() {
	return (
		<>
			<P>The sidebar header has clickable controls for filtering and sorting:</P>
			<Table
				rows={[
					["ALL / ACTIVE / OFF", "Filter by status"],
					["Sort/Group dropdown", "Sort by date or name; group by status or location"],
				]}
			/>
			<P>The search bar filters groups and sessions by name, path, or ID. Scope with a prefix:</P>
			<Table
				rows={[
					["@group:", "Search group names only"],
					["@tab:", "Search sessions/tabs only"],
					["@folder:", "Search by folder/path"],
					["(no prefix)", "Search everything"],
				]}
			/>
			<P>Folder search accepts full paths, ~/paths, or bare names (assumes ~/).</P>
		</>
	);
}

function ActivityGuide() {
	return (
		<>
			<P>Each session shows a coloured status dot:</P>
			<Table
				rows={[
					["Amber (pulsing)", "Claude is computing"],
					["Blue (glow)", "Completed — unread"],
					["Green (glow)", "Waiting for input"],
					["Grey", "Offline"],
				]}
			/>
			<P>
				Unread is cleared when you click the pane, click the session in the sidebar, or type in it.
			</P>
			<P>
				Enable a completion sound in Preferences to get an audio notification when a session
				finishes.
			</P>
		</>
	);
}

function ActionsGuide() {
	return (
		<>
			<P>Right-click a session in the sidebar for:</P>
			<Table
				rows={[
					["Rename", "Set a display name for the session."],
					["Delete", "Permanently removes conversation file. Cannot be undone."],
				]}
			/>
		</>
	);
}

function IgnoreGuide() {
	return (
		<>
			<P>
				Hide sessions from the sidebar via Preferences &gt; Ignore Patterns. One pattern per line,
				matched against session name and path (relative to home directory).
			</P>
			<P>
				Supports globs: <Code>*</Code> (any characters within a segment), <Code>**</Code> (any
				characters across segments), <Code>?</Code> (single character). Prefix with <Code>!</Code>{" "}
				to un-ignore. Lines starting with <Code>#</Code> are comments.
			</P>
		</>
	);
}

function GroupsGuide() {
	return (
		<>
			<P>
				Drag sessions onto a group header to add them. If the group is full, it automatically
				expands to the next enabled layout. Drag a grouped session onto the sessions list to ungroup
				it.
			</P>
			<P>Drag group headers to reorder them. A line shows where the group will be inserted.</P>
			<P>
				Change tiling layouts from the layout icon in the group header. Enable or disable layouts in
				Preferences.
			</P>
			<P>
				Cycle between groups with <Kbd>Ctrl+Tab</Kbd> / <Kbd>Ctrl+Shift+Tab</Kbd>, or jump directly
				with <Kbd>Cmd+1</Kbd>–<Kbd>9</Kbd>. Delete the active group with <Kbd>Cmd+Delete</Kbd>.
			</P>
		</>
	);
}

function MultiwindowGuide() {
	return (
		<P>
			<Kbd>Cmd+N</Kbd> opens a new window. Windows share the same session pool but have independent
			layouts. Session locking prevents two windows from resuming the same Claude session. New
			windows inherit the active profile.
		</P>
	);
}

function MultiprofileGuide() {
	return (
		<P>
			If you use multiple Claude accounts via <Code>CLAUDE_CONFIG_DIR</Code>, the app auto-detects
			all <Code>~/.claude*</Code> directories. When 2+ profiles exist, a profile pill appears in the
			sidebar footer — click to switch. Each window shows one profile at a time. Rename or hide
			profiles in Preferences.
		</P>
	);
}

function ThemesGuide() {
	return (
		<P>
			Drop JSON theme files into <Code>~/.config/claude-manager/themes/</Code>. See the{" "}
			<button
				type="button"
				onClick={() => {
					import("@tauri-apps/plugin-opener").then(({ openUrl }) =>
						openUrl(
							"https://github.com/JeffreyWardman/claude-manager/blob/main/README.md#custom-themes",
						),
					);
				}}
				style={{
					color: "var(--accent)",
					cursor: "pointer",
					background: "none",
					border: "none",
					padding: 0,
					font: "inherit",
					textDecoration: "underline",
				}}
			>
				README
			</button>{" "}
			for the full JSON schema.
		</P>
	);
}
