import { useEffect, useRef } from "react";

/**
 * Track window focus via Tauri's `onFocusChanged`. Returns a stable `RefObject`
 * (not state) so consumers can read the current value inside callbacks without
 * triggering re-renders on every focus flip. `onChange` fires on each
 * transition; the listener is torn down on unmount.
 *
 * Seeded from `document.hasFocus()` so the initial value is correct even if
 * the user Cmd+Tabs away before the async Tauri-window import resolves.
 */
export function useWindowFocus(onChange?: (focused: boolean) => void): {
	focusedRef: React.RefObject<boolean>;
} {
	const focusedRef = useRef(typeof document !== "undefined" ? document.hasFocus() : true);
	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;

	useEffect(() => {
		let cancelled = false;
		let unlisten: (() => void) | null = null;
		import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
			if (cancelled) {
				return;
			}
			getCurrentWindow()
				.onFocusChanged(({ payload: focused }) => {
					if (cancelled) {
						return;
					}
					focusedRef.current = focused;
					onChangeRef.current?.(focused);
				})
				.then((fn) => {
					if (cancelled) {
						fn();
					} else {
						unlisten = fn;
					}
				});
		});
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, []);

	return { focusedRef };
}
