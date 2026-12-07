import { useState } from "react";
import type { Theme } from "../../themes";
import { fuzzyMatch, pairThemes } from "../../themeUtils";
import { noAutocorrect } from "../../utils";

interface Props {
	theme: Theme;
	allThemes: Theme[];
	setThemeId: (id: string) => void;
	previewTheme: (t: Theme) => void;
	clearPreview: () => void;
}

export function ThemeTab({ theme, allThemes, setThemeId, previewTheme, clearPreview }: Props) {
	const [search, setSearch] = useState("");
	const filtered = allThemes.filter((t) => !search || fuzzyMatch(t.name, search.toLowerCase()));
	return (
		<div style={{ flex: 1, overflowY: "auto", paddingRight: 12 }}>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					marginBottom: 8,
				}}
			>
				<div
					style={{
						fontSize: 10,
						fontWeight: 600,
						letterSpacing: "0.06em",
						color: "var(--text-muted)",
					}}
				>
					THEME
				</div>
				<input
					aria-label="Search themes"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					{...noAutocorrect}
					placeholder="Search..."
					style={{
						flex: 1,
						background: "var(--bg-main)",
						border: "1px solid var(--border)",
						borderRadius: 4,
						color: "var(--text-primary)",
						fontSize: 11,
						padding: "4px 8px",
						outline: "none",
						fontFamily: "inherit",
					}}
				/>
			</div>
			<div
				role="group"
				aria-label="Themes"
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 8,
				}}
				onMouseLeave={() => clearPreview()}
			>
				{pairThemes(filtered).flatMap(({ dark, light }) => [
					light ? (
						<ThemeCard
							key={light.id}
							theme={light}
							isActive={light.id === theme.id}
							onSelect={setThemeId}
							onPreview={previewTheme}
						/>
					) : (
						<div key={`empty-light-${dark?.id}`} />
					),
					dark ? (
						<ThemeCard
							key={dark.id}
							theme={dark}
							isActive={dark.id === theme.id}
							onSelect={setThemeId}
							onPreview={previewTheme}
						/>
					) : (
						<div key={`empty-dark-${light?.id}`} />
					),
				])}
			</div>
		</div>
	);
}

interface CardProps {
	theme: Theme;
	isActive: boolean;
	onSelect: (id: string) => void;
	onPreview: (t: Theme) => void;
}

function ThemeCard({ theme: t, isActive, onSelect, onPreview }: CardProps) {
	const palette: ReadonlyArray<string | undefined> = [
		t.terminal.red,
		t.terminal.green,
		t.terminal.yellow,
		t.terminal.blue,
		t.terminal.magenta,
		t.terminal.cyan,
	];
	return (
		<button
			type="button"
			onClick={() => onSelect(t.id)}
			onMouseEnter={() => onPreview(t)}
			aria-pressed={isActive}
			aria-label={`Theme: ${t.name}${isActive ? " (selected)" : ""}`}
			style={{
				background: t.bg.main,
				border: `1px solid ${isActive ? t.accent : t.border}`,
				borderRadius: 6,
				padding: "8px 12px",
				cursor: "pointer",
				textAlign: "left",
				outline: "none",
				transition: "border-color 0.1s",
			}}
		>
			<div style={{ display: "flex", gap: 3, marginBottom: 8 }}>
				{palette.map((c, i) => (
					<div
						key={i}
						style={{
							width: 9,
							height: 9,
							borderRadius: 2,
							background: c,
						}}
					/>
				))}
			</div>
			<div style={{ marginBottom: 8 }}>
				<div
					style={{
						height: 2,
						borderRadius: 1,
						background: t.text.primary,
						width: "60%",
						marginBottom: 3,
						opacity: 0.8,
					}}
				/>
				<div
					style={{
						height: 2,
						borderRadius: 1,
						background: t.text.muted,
						width: "40%",
					}}
				/>
			</div>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
				}}
			>
				<span
					style={{
						fontSize: 11,
						fontWeight: 500,
						color: t.text.primary,
					}}
				>
					{t.name}
				</span>
				{isActive && <span style={{ fontSize: 10, color: t.accent }}>✓</span>}
			</div>
		</button>
	);
}
