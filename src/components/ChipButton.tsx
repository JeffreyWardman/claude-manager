import type { CSSProperties, ReactNode } from "react";

interface Props {
	active: boolean;
	onClick: () => void;
	children: ReactNode;
	/** Disables the button and applies the "tooSmall" muted styling. */
	disabled?: boolean;
	/** Visual hint when disabled (e.g. "not enough slots"). */
	title?: string;
	ariaLabel?: string;
	/** Compact (10px) vs default (11px) font. */
	size?: "compact" | "default";
	/** Layout overrides for grid-shaped chips (flex column, gap, etc.). */
	style?: CSSProperties;
}

/**
 * Preset/toggle chip button with active/inactive border + background swap.
 * Used by SoundSection sound presets and GroupRow layout picker — anywhere
 * a row of small selectable pills needs to highlight the current selection.
 */
export function ChipButton({
	active,
	onClick,
	children,
	disabled = false,
	title,
	ariaLabel,
	size = "compact",
	style,
}: Props) {
	const fontSize = size === "compact" ? 10 : 11;
	return (
		<button
			type="button"
			disabled={disabled}
			onClick={onClick}
			title={title}
			aria-label={ariaLabel}
			aria-pressed={active}
			style={{
				background: active ? "var(--accent)" : "var(--bg-main)",
				border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
				borderRadius: 4,
				color: active
					? "var(--bg-main)"
					: disabled
						? "var(--text-very-muted)"
						: "var(--text-muted)",
				fontSize,
				padding: "2px 6px",
				minHeight: 24,
				cursor: disabled ? "not-allowed" : "pointer",
				fontFamily: "inherit",
				opacity: disabled ? 0.4 : 1,
				textDecoration: disabled ? "line-through" : "none",
				...style,
			}}
		>
			{children}
		</button>
	);
}
