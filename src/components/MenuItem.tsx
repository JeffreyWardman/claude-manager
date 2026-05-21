import type { CSSProperties, ReactNode } from "react";

interface Props {
	onClick: () => void;
	variant?: "default" | "danger";
	children: ReactNode;
	style?: CSSProperties;
	/**
	 * Marks this item as the current/active one in a list of peers (e.g.
	 * the active profile in a profile-switch menu). WCAG 4.1.2 — when an
	 * item is visually highlighted as "selected", screen readers need an
	 * equivalent attribute.
	 */
	ariaCurrent?: boolean;
}

const baseStyle: CSSProperties = {
	display: "block",
	width: "100%",
	background: "none",
	border: "none",
	color: "var(--text-secondary)",
	fontSize: 13,
	textAlign: "left",
	padding: "6px 12px",
	cursor: "pointer",
	fontFamily: "inherit",
};

function onHover(e: React.MouseEvent<HTMLButtonElement>): void {
	e.currentTarget.style.background = "var(--item-hover)";
}

function onUnhover(e: React.MouseEvent<HTMLButtonElement>): void {
	e.currentTarget.style.background = "none";
}

/**
 * Standard menu item button shared by all context menus and dropdowns.
 * `variant="danger"` switches the text color; `style` lets callers override
 * per-item (e.g. active-profile highlight).
 */
export function MenuItem({ onClick, variant = "default", children, style, ariaCurrent }: Props) {
	const merged: CSSProperties = {
		...baseStyle,
		...(variant === "danger" ? { color: "var(--danger)" } : null),
		...style,
	};
	return (
		<button
			type="button"
			role="menuitem"
			aria-current={ariaCurrent ? "true" : undefined}
			onClick={onClick}
			style={merged}
			onMouseEnter={onHover}
			onMouseLeave={onUnhover}
		>
			{children}
		</button>
	);
}
