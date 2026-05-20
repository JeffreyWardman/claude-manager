import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import { useWindowFocus } from "./useWindowFocus";

/**
 * Drives the macOS dock badge from window-focus + unread-count state.
 *
 * - When focus is lost AND there are unreads, set the badge.
 * - When focus is regained, clear the badge AND mark the currently-selected
 *   session as read.
 *
 * Returns the `windowFocusedRef` so callers can ALSO use the focus state when
 * deciding whether to mark a session unread on a `computing → waiting`
 * transition (we want to mark unread even for the focused session if the
 * window is not active — otherwise Cmd+Tabbing away never shows the badge).
 */
export function useDockBadge(
	unreadCount: number,
	selectedId: string | null,
	clearUnread: (id: string) => void,
): { windowFocusedRef: React.RefObject<boolean> } {
	const unreadCountRef = useRef(0);
	unreadCountRef.current = unreadCount;
	const selectedIdRef = useRef(selectedId);
	selectedIdRef.current = selectedId;
	const clearUnreadRef = useRef(clearUnread);
	clearUnreadRef.current = clearUnread;

	const { focusedRef } = useWindowFocus((focused) => {
		if (focused) {
			invoke("set_badge_count", { count: null }).catch(() => {});
			if (selectedIdRef.current) {
				clearUnreadRef.current(selectedIdRef.current);
			}
		} else if (unreadCountRef.current > 0) {
			invoke("set_badge_count", { count: unreadCountRef.current }).catch(() => {});
		}
	});

	useEffect(() => {
		if (focusedRef.current) {
			return;
		}
		// Mirror the unread count to the dock badge whenever it changes while
		// the window is unfocused — including transitions to 0 (e.g. a session
		// was deleted in the background), which must clear a stale badge.
		invoke("set_badge_count", { count: unreadCount > 0 ? unreadCount : null }).catch(() => {});
	}, [unreadCount, focusedRef]);

	return { windowFocusedRef: focusedRef };
}
