import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { readBool, readString, StorageKeys, writeString } from "../../storage";
import type { PaneLayout, Profile } from "../../types";
import { GeneralSection } from "./Preferences/GeneralSection";
import { IgnoreSection } from "./Preferences/IgnoreSection";
import { LayoutsSection } from "./Preferences/LayoutsSection";
import { ProfilesSection } from "./Preferences/ProfilesSection";
import { SoundSection } from "./Preferences/SoundSection";
import { SectionNav } from "./SectionNav";

type PrefSection = "layouts" | "general" | "sound" | "ignore" | "profiles";

interface Props {
	enabledLayouts: PaneLayout[];
	onChangeEnabledLayouts: (next: PaneLayout[]) => void;
	hideStaleEnabled: boolean;
	hideStaleMin: number;
	onChangeHideStale: (enabled: boolean, min: number) => void;
	hideOldEnabled: boolean;
	hideOldDays: number;
	onChangeHideOld: (enabled: boolean, days: number) => void;
	maxSessions: number;
	onChangeMaxSessions: (n: number) => void;
	aliveSessionCount: number;
	onReloadActiveSessions: () => void;
	profiles: Profile[];
	onSaveProfiles: (profiles: Profile[]) => void;
	onRefreshProfiles: () => void;
}

export function PreferencesTab({
	enabledLayouts,
	onChangeEnabledLayouts,
	hideStaleEnabled,
	hideStaleMin,
	onChangeHideStale,
	hideOldEnabled,
	hideOldDays,
	onChangeHideOld,
	maxSessions,
	onChangeMaxSessions,
	aliveSessionCount,
	onReloadActiveSessions,
	profiles,
	onSaveProfiles,
	onRefreshProfiles,
}: Props) {
	const [prefSection, setPrefSection] = useState<PrefSection>("general");
	const [skipPermissions, setSkipPermissions] = useState(() =>
		readBool(StorageKeys.skipPermissions, false),
	);
	const [pendingReload, setPendingReload] = useState(false);
	const [ignorePatterns, setIgnorePatterns] = useState(() =>
		readString(StorageKeys.ignorePatterns, ""),
	);
	const [customShell, setCustomShell] = useState(() => readString(StorageKeys.defaultShell, ""));
	const [notifSound, setNotifSound] = useState(() => readBool(StorageKeys.notifSoundEnabled, true));
	const [notifSoundPath, setNotifSoundPath] = useState(() =>
		readString(StorageKeys.notifSoundPath, ""),
	);
	const [platform, setPlatform] = useState("macos");
	useEffect(() => {
		invoke<string>("get_platform")
			.then((p) => {
				setPlatform(p);
				if (p === "windows" && !readString(StorageKeys.notifSoundPath, "")) {
					const defaultPath = "C:\\Windows\\Media\\Windows Ding.wav";
					setNotifSoundPath(defaultPath);
					writeString(StorageKeys.notifSoundPath, defaultPath);
				}
			})
			.catch(() => {});
	}, []);

	return (
		<div style={{ display: "flex", flex: 1, minHeight: 0 }}>
			<SectionNav
				items={
					[
						{ key: "general", label: "General" },
						{ key: "layouts", label: "Layouts" },
						{ key: "sound", label: "Sound" },
						{ key: "ignore", label: "Filters" },
						{ key: "profiles", label: "Profiles", hidden: profiles.length < 2 },
					] satisfies { key: PrefSection; label: string; hidden?: boolean }[]
				}
				active={prefSection}
				onSelect={setPrefSection}
			/>
			<div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
				{prefSection === "layouts" && (
					<LayoutsSection
						enabledLayouts={enabledLayouts}
						onChangeEnabledLayouts={onChangeEnabledLayouts}
					/>
				)}
				{prefSection === "general" && (
					<GeneralSection
						skipPermissions={skipPermissions}
						setSkipPermissions={setSkipPermissions}
						pendingReload={pendingReload}
						setPendingReload={setPendingReload}
						aliveSessionCount={aliveSessionCount}
						onReloadActiveSessions={onReloadActiveSessions}
						customShell={customShell}
						setCustomShell={setCustomShell}
					/>
				)}
				{prefSection === "sound" && (
					<SoundSection
						platform={platform}
						notifSound={notifSound}
						setNotifSound={setNotifSound}
						notifSoundPath={notifSoundPath}
						setNotifSoundPath={setNotifSoundPath}
					/>
				)}
				{prefSection === "ignore" && (
					<IgnoreSection
						hideStaleEnabled={hideStaleEnabled}
						hideStaleMin={hideStaleMin}
						onChangeHideStale={onChangeHideStale}
						hideOldEnabled={hideOldEnabled}
						hideOldDays={hideOldDays}
						onChangeHideOld={onChangeHideOld}
						maxSessions={maxSessions}
						onChangeMaxSessions={onChangeMaxSessions}
						ignorePatterns={ignorePatterns}
						setIgnorePatterns={setIgnorePatterns}
					/>
				)}
				{prefSection === "profiles" && (
					<ProfilesSection
						profiles={profiles}
						onSaveProfiles={onSaveProfiles}
						onRefreshProfiles={onRefreshProfiles}
					/>
				)}
			</div>
		</div>
	);
}
