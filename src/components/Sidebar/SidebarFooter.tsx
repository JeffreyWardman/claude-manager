import type { Profile } from "../../types";
import { MenuItem } from "../MenuItem";
import { hoverColor, mutedHoverHandlers, popoverPanelStyle } from "./styles";

interface Props {
	profiles: Profile[];
	activeProfile: Profile | null;
	onOpenPalette: () => void;
	onOpenSettings: () => void;
	onSwitchProfile: (id: string) => void;
	profileDropdownOpen: boolean;
	setProfileDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function SidebarFooter({
	profiles,
	activeProfile,
	onOpenPalette,
	onOpenSettings,
	onSwitchProfile,
	profileDropdownOpen,
	setProfileDropdownOpen,
}: Props) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				padding: "0 12px",
				gap: 12,
				height: 32,
				borderTop: "1px solid var(--border)",
				color: "var(--text-muted)",
				fontSize: 11,
				flexShrink: 0,
			}}
		>
			<button
				type="button"
				aria-label="Command palette"
				onClick={onOpenPalette}
				style={{
					background: "none",
					border: "none",
					color: "var(--text-muted)",
					cursor: "pointer",
					fontSize: 12,
					padding: "4px",
					minHeight: 24,
					minWidth: 24,
					fontFamily: "inherit",
					fontWeight: 500,
				}}
				{...mutedHoverHandlers}
			>
				⌘K
			</button>
			{profiles.length > 1 && activeProfile && (
				<div style={{ position: "relative", marginLeft: "auto" }}>
					<button
						type="button"
						aria-label={`Profile: ${activeProfile.name}`}
						aria-haspopup="menu"
						aria-expanded={profileDropdownOpen}
						onClick={(e) => {
							e.stopPropagation();
							setProfileDropdownOpen((o) => !o);
						}}
						style={{
							background: "var(--item-hover)",
							border: "none",
							color: "var(--text-secondary)",
							cursor: "pointer",
							fontSize: 10,
							padding: "2px 8px",
							borderRadius: 4,
							fontFamily: "inherit",
							minHeight: 24,
						}}
						{...hoverColor("var(--text-secondary)", "var(--text-primary)")}
					>
						{activeProfile.name} ▾
					</button>
					{profileDropdownOpen && (
						<div
							role="menu"
							onMouseDown={(e) => e.stopPropagation()}
							style={{
								...popoverPanelStyle,
								position: "absolute",
								bottom: "100%",
								right: 0,
								marginBottom: 4,
								minWidth: 140,
							}}
						>
							{profiles.map((profile) => (
								<MenuItem
									key={profile.id}
									onClick={() => {
										onSwitchProfile(profile.id);
										setProfileDropdownOpen(false);
									}}
									ariaCurrent={profile.id === activeProfile.id}
									style={{
										fontWeight: profile.id === activeProfile.id ? 500 : 400,
										color:
											profile.id === activeProfile.id
												? "var(--text-primary)"
												: "var(--text-secondary)",
									}}
								>
									{profile.name}
								</MenuItem>
							))}
						</div>
					)}
				</div>
			)}
			<button
				type="button"
				aria-label="Settings"
				onClick={onOpenSettings}
				title="Preferences (⌘P)"
				style={{
					marginLeft: profiles.length > 1 ? undefined : "auto",
					background: "none",
					border: "none",
					color: "var(--text-muted)",
					cursor: "pointer",
					fontSize: 14,
					padding: "4px",
					minHeight: 24,
					minWidth: 24,
					fontFamily: "inherit",
					fontWeight: 500,
				}}
				{...mutedHoverHandlers}
			>
				?
			</button>
		</div>
	);
}
