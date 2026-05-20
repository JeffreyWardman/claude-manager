import { useRef, useState } from "react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useTheme } from "../ThemeContext";
import type { PaneLayout, Profile } from "../types";
import { modalBackdropStyle } from "../utils";
import { AboutTab } from "./Settings/AboutTab";
import { GuideTab } from "./Settings/GuideTab";
import { HotkeysTab } from "./Settings/HotkeysTab";
import { PreferencesTab } from "./Settings/PreferencesTab";
import { ThemeTab } from "./Settings/ThemeTab";
import { TabStrip } from "./TabStrip";

interface Props {
	onClose: () => void;
	enabledLayouts: PaneLayout[];
	onChangeEnabledLayouts: (layouts: PaneLayout[]) => void;
	profiles: Profile[];
	onSaveProfiles: (profiles: Profile[]) => void;
	onRefreshProfiles: () => void;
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
}

type Tab = "preferences" | "theme" | "hotkeys" | "guide" | "about";

const SETTINGS_TABS = [
	{ id: "preferences" as Tab, label: "Preferences" },
	{ id: "theme" as Tab, label: "Theme" },
	{ id: "hotkeys" as Tab, label: "Hotkeys" },
	{ id: "guide" as Tab, label: "Guide" },
	{ id: "about" as Tab, label: "About" },
];

export function Settings({
	onClose,
	enabledLayouts,
	onChangeEnabledLayouts,
	profiles,
	onSaveProfiles,
	onRefreshProfiles,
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
}: Props) {
	const { theme, allThemes, setThemeId, previewTheme, clearPreview } = useTheme();
	const [tab, setTab] = useState<Tab>("preferences");

	const handleClose = () => {
		clearPreview();
		onClose();
	};
	const dialogRef = useRef<HTMLDivElement>(null);
	useFocusTrap(dialogRef, handleClose);

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click-to-dismiss; Escape is handled by useFocusTrap
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Settings"
			style={{ ...modalBackdropStyle, alignItems: "center", paddingTop: 0 }}
			onClick={handleClose}
		>
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: stopPropagation prevents backdrop dismiss */}
			<div
				ref={dialogRef}
				style={{
					background: "var(--bg-sidebar)",
					border: "1px solid var(--border)",
					borderRadius: 8,
					width: 560,
					maxWidth: "90vw",
					height: "60vh",
					maxHeight: "90vh",
					padding: 24,
					display: "flex",
					flexDirection: "column",
					boxShadow: "0 24px 48px rgba(0,0,0,0.6)",
				}}
				onClick={(e) => e.stopPropagation()}
			>
				{/* Header */}
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						marginBottom: 16,
					}}
				>
					<span
						style={{
							fontSize: 13,
							fontWeight: 600,
							color: "var(--text-primary)",
						}}
					>
						Settings
					</span>
					<button
						type="button"
						aria-label="Close settings"
						onClick={handleClose}
						style={{
							background: "none",
							border: "none",
							color: "var(--text-muted)",
							cursor: "pointer",
							fontSize: 16,
							lineHeight: 1,
							padding: "8px",
						}}
						onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text-primary)")}
						onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
					>
						×
					</button>
				</div>

				{/* Tabs. The wrapping div is purely visual; TabStrip emits the
				    single `role="tablist"` — nesting two tablists is an ARIA
				    structural error and confuses assistive tech. */}
				<TabStrip
					variant="underline"
					fontSize={12}
					ariaLabel="Settings sections"
					containerStyle={{
						display: "flex",
						gap: 4,
						borderBottom: "1px solid var(--border)",
						marginBottom: 16,
					}}
					tabs={SETTINGS_TABS}
					active={tab}
					onSelect={setTab}
				/>

				{/* Content */}
				<div
					style={{
						flex: 1,
						overflow: "hidden",
						minHeight: 0,
						display: "flex",
						flexDirection: "column",
					}}
				>
					{tab === "preferences" && (
						<PreferencesTab
							enabledLayouts={enabledLayouts}
							onChangeEnabledLayouts={onChangeEnabledLayouts}
							hideStaleEnabled={hideStaleEnabled}
							hideStaleMin={hideStaleMin}
							onChangeHideStale={onChangeHideStale}
							hideOldEnabled={hideOldEnabled}
							hideOldDays={hideOldDays}
							onChangeHideOld={onChangeHideOld}
							maxSessions={maxSessions}
							onChangeMaxSessions={onChangeMaxSessions}
							aliveSessionCount={aliveSessionCount}
							onReloadActiveSessions={onReloadActiveSessions}
							profiles={profiles}
							onSaveProfiles={onSaveProfiles}
							onRefreshProfiles={onRefreshProfiles}
						/>
					)}

					{tab === "theme" && (
						<ThemeTab
							theme={theme}
							allThemes={allThemes}
							setThemeId={setThemeId}
							previewTheme={previewTheme}
							clearPreview={clearPreview}
						/>
					)}

					{tab === "hotkeys" && <HotkeysTab />}

					{tab === "guide" && <GuideTab />}

					{tab === "about" && <AboutTab />}
				</div>
			</div>
		</div>
	);
}
