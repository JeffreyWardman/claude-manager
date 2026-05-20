import { useRef } from "react";
import { usePointerDrag } from "../hooks/usePointerDrag";

const KEYBOARD_STEP = 8;

interface Props {
	width: number;
	min: number;
	max: number;
	onChange: (next: number) => void;
}

/**
 * Vertical separator between the sidebar and the main pane. Drag with the
 * mouse OR adjust with ArrowLeft/ArrowRight when the separator has focus.
 * Persistence is the caller's job — `onChange` fires with the clamped width
 * for both interaction modes.
 */
export function SidebarResizer({ width, min, max, onChange }: Props) {
	const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
	const start = usePointerDrag({
		onMove: (e) => {
			const s = dragRef.current;
			if (!s) {
				return;
			}
			onChange(Math.max(min, Math.min(max, s.startWidth + e.clientX - s.startX)));
		},
		onEnd: () => {
			dragRef.current = null;
		},
	});
	return (
		<div
			role="separator"
			tabIndex={0}
			aria-orientation="vertical"
			aria-valuenow={width}
			aria-valuemin={min}
			aria-valuemax={max}
			aria-label="Resize sidebar"
			onMouseDown={(e) => {
				dragRef.current = { startX: e.clientX, startWidth: width };
				start(e);
			}}
			onKeyDown={(e) => {
				if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") {
					return;
				}
				e.preventDefault();
				const delta = e.key === "ArrowRight" ? KEYBOARD_STEP : -KEYBOARD_STEP;
				onChange(Math.max(min, Math.min(max, width + delta)));
			}}
			style={{
				width: 4,
				cursor: "col-resize",
				flexShrink: 0,
				background: "var(--bg-sidebar)",
				transition: "background 0.1s",
			}}
			onMouseEnter={(e) => {
				e.currentTarget.style.background = "var(--border)";
			}}
			onMouseLeave={(e) => {
				e.currentTarget.style.background = "var(--bg-sidebar)";
			}}
		/>
	);
}
