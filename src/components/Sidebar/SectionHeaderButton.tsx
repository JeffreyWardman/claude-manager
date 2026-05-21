import type { CSSProperties, ReactNode } from "react";
import { CollapseChevron } from "./CollapseChevron";
import { mutedHoverHandlers, sectionLabel } from "./styles";

interface Props {
	label: ReactNode;
	collapsed: boolean;
	onToggle: () => void;
	ariaLabel: string;
	/** Optional count rendered right-aligned (used by status/location group headers). */
	count?: number;
	/** Optional className for tailwind layout overrides (padding, flex, etc.). */
	className?: string;
	/** Optional inline style merged on top of the shared label style. */
	style?: CSSProperties;
}

/**
 * Collapsible section-header button shared by the GROUPS pane header and the
 * status/location group headers. Owns the chevron, uppercase styling, aria
 * attributes, and the muted↔secondary hover. Trailing actions (like the "+"
 * new-group button) are siblings, not children — composed by the caller.
 */
export function SectionHeaderButton({
	label,
	collapsed,
	onToggle,
	ariaLabel,
	count,
	className,
	style,
}: Props) {
	return (
		<button
			type="button"
			aria-label={ariaLabel}
			aria-expanded={!collapsed}
			onClick={onToggle}
			className={className}
			style={{
				...sectionLabel,
				background: "none",
				border: "none",
				cursor: "pointer",
				display: "flex",
				alignItems: "center",
				gap: 4,
				fontFamily: "inherit",
				flex: 1,
				textAlign: "left",
				// 24×24 minimum hit target (WCAG 2.5.8). Section headers sit in
				// flex rows next to other interactive buttons (e.g. the GROUPS
				// "+" button at `gap: 4`), so the spacing exception doesn't
				// apply — each target needs to clear 24px on its own.
				minHeight: 24,
				// Padding is intentionally NOT set here — callers either supply it
				// via `className` (Tailwind) or `style`, or rely on a wrapper div
				// to provide it. Setting padding here would silently override any
				// className-based padding (inline-style wins over CSS classes).
				...style,
			}}
			{...mutedHoverHandlers}
		>
			<CollapseChevron collapsed={collapsed} />
			<span
				style={{
					overflow: "hidden",
					textOverflow: "ellipsis",
					whiteSpace: "nowrap",
				}}
			>
				{label}
			</span>
			{count !== undefined && (
				<span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
					{count}
				</span>
			)}
		</button>
	);
}
