import { useLayoutEffect, useRef, useState } from "react";

/**
 * Renders a fixed-position container at (x, y), measures it after mount, and
 * flips it above the cursor (or shifts it left) when it would overflow the
 * viewport. Used by sidebar context menus.
 */
export function PositionedMenu({
	x,
	y,
	style,
	children,
	...rest
}: { x: number; y: number; children: React.ReactNode } & Omit<
	React.HTMLAttributes<HTMLDivElement>,
	"ref"
>) {
	const ref = useRef<HTMLDivElement>(null);
	const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

	useLayoutEffect(() => {
		const node = ref.current;
		if (!node) {
			return;
		}
		// Reset to origin so measurement reflects the requested position, not the
		// previously-adjusted one (the same instance is reused across right-clicks).
		node.style.left = `${x}px`;
		node.style.top = `${y}px`;
		const rect = node.getBoundingClientRect();
		const margin = 4;
		const left =
			x + rect.width > window.innerWidth - margin
				? Math.max(margin, window.innerWidth - rect.width - margin)
				: x;
		const top =
			y + rect.height > window.innerHeight - margin ? Math.max(margin, y - rect.height) : y;
		setCoords({ left, top });
	}, [x, y]);

	return (
		<div
			ref={ref}
			{...rest}
			style={{
				...(style ?? {}),
				position: "fixed",
				left: coords?.left ?? x,
				top: coords?.top ?? y,
			}}
		>
			{children}
		</div>
	);
}
