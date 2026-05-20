import type { CSSProperties } from "react";

interface Props {
	collapsed: boolean;
	style?: CSSProperties;
}

/**
 * Right-pointing chevron (▾) that rotates to face down when expanded.
 * Used in three places — the GROUPS section header, status/location section
 * headers, and individual GroupRow headers — so the rotation/transition
 * details stay in one place.
 */
export function CollapseChevron({ collapsed, style }: Props) {
	return (
		<span
			aria-hidden="true"
			style={{
				display: "inline-block",
				transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)",
				transition: "transform 0.1s",
				fontSize: 10,
				lineHeight: 1,
				...style,
			}}
		>
			▾
		</span>
	);
}
