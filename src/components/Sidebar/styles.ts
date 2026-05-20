import type { CSSProperties } from "react";

/** Compact 24x24 icon-button used across the sidebar header, filters, search clear, etc. */
export const iconBtn: CSSProperties = {
	background: "none",
	border: "none",
	color: "var(--text-very-muted)",
	cursor: "pointer",
	fontSize: 13,
	lineHeight: 1,
	padding: "2px 4px",
	minHeight: 24,
	minWidth: 24,
	display: "inline-flex",
	alignItems: "center",
	justifyContent: "center",
	borderRadius: 4,
};

/** Small uppercase section heading style (used for SORT / GROUP BY / ACTIVE / OFFLINE labels). */
export const sectionLabel: CSSProperties = {
	fontSize: 10,
	fontWeight: 600,
	letterSpacing: "0.06em",
	color: "var(--text-muted)",
};

/** Shared container style for floating menu / dropdown panels. */
export const popoverPanelStyle: CSSProperties = {
	background: "var(--bg-sidebar)",
	border: "1px solid var(--border)",
	borderRadius: 6,
	boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
	zIndex: 1000,
	padding: "4px 0",
};

/**
 * Build mouse handlers that swap the element's color between two values on
 * hover. The base color is restored on leave. Used pervasively in the sidebar
 * — different headers use different color pairs (muted↔secondary,
 * secondary↔primary, accent↔primary, etc.).
 *
 * The returned object is fresh on every call, which is fine because none of
 * the sidebar buttons are memoized. Cache via a module-level map if that
 * changes.
 */
export function hoverColor(base: string, hover: string) {
	return {
		onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
			e.currentTarget.style.color = hover;
		},
		onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
			e.currentTarget.style.color = base;
		},
	};
}

/** Common case: text-muted ↔ text-secondary. Kept for callsite brevity. */
export const mutedHoverHandlers = hoverColor("var(--text-muted)", "var(--text-secondary)");
