import { useCallback, useEffect, useRef } from "react";

interface PointerDragOptions {
	/** Cursor to apply on body during the drag. Default: "" (inherits). */
	cursor?: string;
	/** Class to toggle on body during the drag. Default: "resizing-sidebar". */
	bodyClass?: string;
	/** Called with the move event each tick. */
	onMove: (event: MouseEvent) => void;
	/** Called once when the drag releases. */
	onEnd?: () => void;
}

/**
 * Returns a `start(event)` callback that attaches global mousemove/mouseup
 * listeners and toggles body cursor/class for the duration of the drag.
 *
 * Used for sidebar resize (App.tsx) and pane-grid divider drag (GridLayout.tsx)
 * — both follow the same pointer-lifecycle pattern. On unmount mid-drag the
 * listeners and body class/cursor are restored via the cleanup effect, so a
 * component going away while the user is holding the mouse doesn't leave the
 * page in a "resizing" state.
 */
export function usePointerDrag({
	cursor,
	bodyClass,
	onMove,
	onEnd,
}: PointerDragOptions): (event: React.MouseEvent | React.PointerEvent) => void {
	const activeRef = useRef<{ cleanup: () => void } | null>(null);

	useEffect(() => {
		return () => {
			activeRef.current?.cleanup();
			activeRef.current = null;
		};
	}, []);

	return useCallback(
		(event: React.MouseEvent | React.PointerEvent) => {
			// Re-entrant safety: if a prior drag's `mouseup` never fired
			// (sticky button, dropped WKWebView event), tear it down before
			// installing fresh listeners — otherwise the orphaned listeners
			// accumulate and keep mutating refs.
			activeRef.current?.cleanup();
			event.preventDefault();
			const cls = bodyClass ?? "resizing-sidebar";
			if (cursor) {
				document.body.style.cursor = cursor;
				document.body.style.userSelect = "none";
			}
			document.body.classList.add(cls);

			const move = (ev: MouseEvent) => onMove(ev);
			const cleanup = () => {
				if (cursor) {
					document.body.style.cursor = "";
					document.body.style.userSelect = "";
				}
				document.body.classList.remove(cls);
				window.removeEventListener("mousemove", move);
				window.removeEventListener("mouseup", up);
				activeRef.current = null;
			};
			const up = () => {
				cleanup();
				onEnd?.();
			};
			activeRef.current = { cleanup };
			window.addEventListener("mousemove", move);
			window.addEventListener("mouseup", up);
		},
		[cursor, bodyClass, onMove, onEnd],
	);
}
