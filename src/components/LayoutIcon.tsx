import { LAYOUT_DEFS } from "../layouts";
import type { PaneLayout } from "../types";

/**
 * Small visual preview of a pane layout, used in layout-picker dropdowns and
 * the Settings tile picker. Renders one filled bar per slot positioned via
 * the layout's `cells` grid coordinates.
 */
export function LayoutIcon({ layout }: { layout: PaneLayout }) {
	const entry = LAYOUT_DEFS[layout];
	if (!entry) {
		return null;
	}
	const { cols, rows, cells } = entry;
	return (
		<div
			style={{
				display: "grid",
				gridTemplateColumns: `repeat(${cols}, 1fr)`,
				gridTemplateRows: `repeat(${rows}, 1fr)`,
				gap: 1,
			}}
		>
			{cells.map(([gc, gr], i) => (
				<div
					key={i}
					style={{
						gridColumn: gc,
						gridRow: gr,
						width: "100%",
						height: 4,
						background: "currentColor",
						borderRadius: 1,
						minWidth: 5,
					}}
				/>
			))}
		</div>
	);
}
