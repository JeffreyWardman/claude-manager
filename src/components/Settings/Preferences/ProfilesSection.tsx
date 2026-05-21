import type { Profile } from "../../../types";
import { formatCwd, noAutocorrect } from "../../../utils";
import { SECTION_HEADER_STYLE } from "./sharedStyles";

interface Props {
	profiles: Profile[];
	onSaveProfiles: (profiles: Profile[]) => void;
	onRefreshProfiles: () => void;
}

export function ProfilesSection({ profiles, onSaveProfiles, onRefreshProfiles }: Props) {
	const visible = profiles.filter((p) => !p.hidden);
	const hidden = profiles.filter((p) => p.hidden);
	const renderProfile = (profile: Profile) => (
		<div
			key={profile.id}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 8,
				padding: "6px 8px",
				borderRadius: 6,
				background: "var(--item-hover)",
				opacity: profile.hidden ? 0.5 : 1,
			}}
		>
			<button
				type="button"
				aria-label={profile.hidden ? "Show profile" : "Hide profile"}
				aria-pressed={profile.hidden}
				onClick={() => {
					const updated = profiles.map((p) =>
						p.id === profile.id ? { ...p, hidden: !p.hidden } : p,
					);
					onSaveProfiles(updated);
				}}
				style={{
					background: "none",
					border: "none",
					cursor: "pointer",
					color: profile.hidden ? "var(--text-very-muted)" : "var(--text-muted)",
					fontSize: 14,
					padding: "2px 4px",
					minHeight: 24,
					minWidth: 24,
					flexShrink: 0,
				}}
			>
				{profile.hidden ? "◡" : "◠"}
			</button>
			<input
				aria-label="Profile name"
				value={profile.name}
				{...noAutocorrect}
				onChange={(e) => {
					const updated = profiles.map((p) =>
						p.id === profile.id ? { ...p, name: e.target.value } : p,
					);
					onSaveProfiles(updated);
				}}
				style={{
					flex: 1,
					background: "none",
					border: "none",
					color: "var(--text-primary)",
					fontSize: 13,
					fontFamily: "inherit",
					outline: "none",
				}}
			/>
			<span
				style={{
					fontSize: 10,
					color: "var(--text-very-muted)",
					flexShrink: 0,
				}}
			>
				{formatCwd(profile.path)}
			</span>
		</div>
	);

	return (
		<>
			<div style={SECTION_HEADER_STYLE}>PROFILES</div>
			<div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
				{visible.map(renderProfile)}
				{hidden.length > 0 && (
					<>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
								marginTop: 4,
							}}
						>
							<div style={{ flex: 1, height: 1, background: "var(--border)" }} />
							<span
								style={{
									fontSize: 10,
									color: "var(--text-muted)",
									letterSpacing: "0.06em",
									fontWeight: 600,
								}}
							>
								HIDDEN
							</span>
							<div style={{ flex: 1, height: 1, background: "var(--border)" }} />
						</div>
						{hidden.map(renderProfile)}
					</>
				)}
			</div>
			<button
				type="button"
				onClick={onRefreshProfiles}
				style={{
					marginTop: 8,
					background: "none",
					border: "1px solid var(--border)",
					borderRadius: 6,
					color: "var(--text-secondary)",
					cursor: "pointer",
					fontSize: 11,
					padding: "4px 12px",
					minHeight: 24,
					fontFamily: "inherit",
				}}
			>
				Rescan directories
			</button>
		</>
	);
}
