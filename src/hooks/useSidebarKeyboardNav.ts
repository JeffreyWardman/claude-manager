import { useEffect } from "react";
import type { ClaudeSession } from "../types";

export interface UseSidebarKeyboardNavArgs {
	sessions: ClaudeSession[];
	filteredSessions: ClaudeSession[];
	selectedId: string | null;
	anyRenameOpen: boolean;
	itemRefs: React.RefObject<Map<string, HTMLDivElement>>;
	onSelect: (session: ClaudeSession) => void;
	startRename: (session: ClaudeSession) => void;
}

/**
 * Window-level keyboard handler for the sidebar:
 *   - ↑/↓ navigate the filtered session list
 *   - Enter starts an inline rename on the selected session
 *
 * Skips when any rename input is open, when focus is inside a form field,
 * or when the event originated inside an xterm pane.
 */
export function useSidebarKeyboardNav(args: UseSidebarKeyboardNavArgs): void {
	const { sessions, filteredSessions, selectedId, anyRenameOpen, itemRefs, onSelect, startRename } =
		args;

	useEffect(() => {
		const handleKey = (e: KeyboardEvent) => {
			if (anyRenameOpen) {
				return;
			}
			const tag = (e.target as HTMLElement)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") {
				return;
			}
			if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				if ((e.target as HTMLElement)?.closest?.(".xterm")) {
					return;
				}
				const idx = filteredSessions.findIndex((s) => s.session_id === selectedId);
				if (idx === -1) {
					// Selection is not in the unassigned list (e.g. inside a group,
					// or nothing selected yet). Defer to whatever's handling the
					// current focus rather than snapping into this list.
					return;
				}
				e.preventDefault();
				const next = e.key === "ArrowDown" ? idx + 1 : idx - 1;
				const target = filteredSessions[Math.max(0, Math.min(filteredSessions.length - 1, next))];
				if (target) {
					onSelect(target);
					itemRefs.current.get(target.session_id)?.scrollIntoView({ block: "nearest" });
				}
			}
			if (e.key === "Enter" && selectedId) {
				const target = e.target as HTMLElement;
				if (target?.closest?.(".xterm")) {
					return;
				}
				// Don't double-fire when focus is on a button — Enter activates
				// the button AND would start a rename of the selected session
				// (two unrelated actions per keystroke).
				if (target?.tagName === "BUTTON") {
					return;
				}
				const session = sessions.find((s) => s.session_id === selectedId);
				if (session) {
					startRename(session);
				}
			}
		};
		window.addEventListener("keydown", handleKey);
		return () => window.removeEventListener("keydown", handleKey);
	}, [sessions, selectedId, onSelect, anyRenameOpen, filteredSessions, startRename, itemRefs]);
}
