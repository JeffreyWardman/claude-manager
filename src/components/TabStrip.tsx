import type { CSSProperties, ReactNode } from "react";
import { hoverColor } from "./Sidebar/styles";

export interface TabItem<T extends string> {
	id: T;
	label: ReactNode;
	/** Optional aria-label override for icon-only or symbol tabs. */
	ariaLabel?: string;
}

interface Props<T extends string> {
	tabs: readonly TabItem<T>[];
	active: T;
	onSelect: (id: T) => void;
	/** "underline" (Settings) or "minimal" (MainPane/CommandPalette) variant. */
	variant?: "underline" | "minimal";
	/** Font size for the tab labels. */
	fontSize?: number;
	/** Wrapping <div role="tablist"> aria-label. */
	ariaLabel?: string;
	/** Extra style on the tablist container (e.g. gap, padding). */
	containerStyle?: CSSProperties;
}

/**
 * Horizontal `role="tablist"` strip shared by Settings (top tabs), MainPane
 * (view tabs), and CommandPalette (filter tabs). Two visual variants:
 *
 *   - `underline`: active tab gets a 2px accent underline (Settings).
 *   - `minimal`:   active tab brightens text color only (MainPane / palette).
 *
 * Active styling is computed per-tab; hover uses the shared `hoverColor`
 * factory so inactive→hover and active→hover restore the right base.
 */
export function TabStrip<T extends string>({
	tabs,
	active,
	onSelect,
	variant = "minimal",
	fontSize = 11,
	ariaLabel,
	containerStyle,
}: Props<T>) {
	return (
		<div role="tablist" aria-label={ariaLabel} style={containerStyle}>
			{tabs.map((tab) => {
				const isActive = tab.id === active;
				const baseColor =
					variant === "underline"
						? isActive
							? "var(--text-primary)"
							: "var(--text-muted)"
						: isActive
							? "var(--text-secondary)"
							: "var(--text-muted)";
				const hover = variant === "underline" ? "var(--text-primary)" : "var(--text-secondary)";
				return (
					<button
						type="button"
						key={tab.id}
						role="tab"
						aria-selected={isActive}
						aria-label={tab.ariaLabel}
						onClick={() => onSelect(tab.id)}
						style={{
							background: "none",
							border: "none",
							cursor: "pointer",
							fontSize,
							fontWeight: isActive ? (variant === "underline" ? 500 : 600) : 400,
							color: baseColor,
							padding: "4px 8px",
							minHeight: 24,
							letterSpacing: variant === "minimal" ? "0.04em" : undefined,
							borderBottom:
								variant === "underline"
									? isActive
										? "2px solid var(--accent)"
										: "2px solid transparent"
									: undefined,
							fontFamily: "inherit",
							transition: "color 0.1s",
						}}
						{...hoverColor(baseColor, hover)}
					>
						{tab.label}
					</button>
				);
			})}
		</div>
	);
}
