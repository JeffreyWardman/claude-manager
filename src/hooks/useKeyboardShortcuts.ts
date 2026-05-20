import { invoke } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { StorageKeys, writeBool } from "../storage";
import type { PaneGroup } from "../types";

export interface KeyboardShortcutsOptions {
	selectedId: string | null;
	groups: PaneGroup[];
	activeGroupId: string | null;
	activeProfileId: string | null;
	paletteOpen: boolean;
	settingsOpen: boolean;
	configDirRef: React.RefObject<string>;
	refresh: () => void;
	setPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
	setConversationSearchOpen: (open: boolean) => void;
	setSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
	setSidebarVisible: React.Dispatch<React.SetStateAction<boolean>>;
	setNewSessionOpen: (open: boolean) => void;
	activateGroup: (id: string) => void;
	handleDeleteGroup: (id: string) => void;
}

/**
 * Global app keyboard shortcuts:
 *
 * | Combo              | Action                                        |
 * | ------------------ | --------------------------------------------- |
 * | Cmd+K              | Toggle command palette                        |
 * | Cmd+Shift+F        | Open conversation search                      |
 * | Cmd+P              | Toggle Preferences                            |
 * | Cmd+B              | Toggle sidebar                                |
 * | Cmd+T / Cmd+Shift+N| New session                                   |
 * | Cmd+M              | Minimize window                               |
 * | Cmd+N              | New window                                    |
 * | Cmd+W / Cmd+Bksp   | Delete session/group (ignored inside inputs)  |
 * | Ctrl+Tab           | Cycle groups                                  |
 * | Cmd+1..9           | Jump to group N (ignored inside inputs)       |
 *
 * Handler is registered in CAPTURE phase so it runs before xterm receives the
 * key — but Cmd+Backspace inside `<input>`/`<textarea>` is allowed to fall
 * through (common macOS shortcut for "delete word/line").
 */
export function useKeyboardShortcuts(options: KeyboardShortcutsOptions): void {
	const {
		selectedId,
		groups,
		activeGroupId,
		activeProfileId,
		paletteOpen,
		settingsOpen,
		configDirRef,
		refresh,
		setPaletteOpen,
		setConversationSearchOpen,
		setSettingsOpen,
		setSidebarVisible,
		setNewSessionOpen,
		activateGroup,
		handleDeleteGroup,
	} = options;

	useEffect(() => {
		const handleKey = (e: KeyboardEvent) => {
			const mod = e.metaKey || e.ctrlKey;
			if (mod && e.key === "k") {
				e.preventDefault();
				setPaletteOpen((o) => !o);
				return;
			}
			if (mod && e.shiftKey && (e.key === "f" || e.key === "F")) {
				e.preventDefault();
				setConversationSearchOpen(true);
				return;
			}
			if (mod && e.key === "p") {
				e.preventDefault();
				setSettingsOpen((o) => !o);
				return;
			}
			if (mod && e.key === "b") {
				e.preventDefault();
				setSidebarVisible((v) => {
					writeBool(StorageKeys.sidebarVisible, !v);
					return !v;
				});
				return;
			}
			if (mod && (e.key === "t" || (e.shiftKey && e.key === "N"))) {
				const tag = (e.target as HTMLElement)?.tagName;
				if (tag === "INPUT" || tag === "TEXTAREA") {
					return;
				}
				e.preventDefault();
				setNewSessionOpen(true);
				return;
			}
			if (mod && e.key === "m") {
				e.preventDefault();
				import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
					getCurrentWindow().minimize(),
				);
				return;
			}
			if (mod && e.key === "n") {
				e.preventDefault();
				invoke("new_window", { profile: activeProfileId ?? null }).catch(console.error);
				return;
			}
			if (mod && (e.key === "w" || e.key === "Backspace" || e.key === "Delete")) {
				// Don't hijack Cmd+Backspace/Delete inside form controls — that's
				// a common "delete word/line" shortcut on macOS.
				const tag = (e.target as HTMLElement)?.tagName;
				if (tag === "INPUT" || tag === "TEXTAREA") {
					return;
				}
				e.preventDefault();
				if (activeGroupId && (e.key === "Backspace" || e.key === "Delete")) {
					handleDeleteGroup(activeGroupId);
				} else if (selectedId) {
					import("@tauri-apps/plugin-dialog").then(({ ask }) =>
						ask("This will permanently delete the conversation file. This cannot be undone.", {
							title: "Delete session?",
							kind: "warning",
						}).then((confirmed) => {
							if (confirmed) {
								invoke("delete_session", {
									configDir: configDirRef.current,
									sessionId: selectedId,
								})
									.then(() => refresh())
									.catch(console.error);
							}
						}),
					);
				}
				return;
			}

			if (e.ctrlKey && e.key === "Tab" && groups.length > 0) {
				e.preventDefault();
				const currentIdx = groups.findIndex((g) => g.id === activeGroupId);
				const delta = e.shiftKey ? -1 : 1;
				const nextIdx = (currentIdx + delta + groups.length) % groups.length;
				activateGroup(groups[nextIdx].id);
				return;
			}

			if (paletteOpen || settingsOpen) {
				return;
			}
			const tag = (e.target as HTMLElement)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") {
				return;
			}

			if (e.key >= "1" && e.key <= "9" && mod) {
				e.preventDefault();
				const target = groups[Number.parseInt(e.key, 10) - 1];
				if (target) {
					activateGroup(target.id);
				}
				return;
			}
		};
		window.addEventListener("keydown", handleKey, true);
		return () => window.removeEventListener("keydown", handleKey, true);
	}, [
		selectedId,
		paletteOpen,
		settingsOpen,
		groups,
		refresh,
		handleDeleteGroup,
		activeGroupId,
		activateGroup,
		activeProfileId,
		setPaletteOpen,
		setConversationSearchOpen,
		setSettingsOpen,
		setSidebarVisible,
		setNewSessionOpen,
		configDirRef,
	]);
}
