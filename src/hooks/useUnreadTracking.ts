import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import { readBool, readString, StorageKeys } from "../storage";
import type { ActivityState } from "./usePtyActivity";

/**
 * Mark a session "unread" when it transitions `computing → waiting` AND it's
 * either not the currently-selected session, or the window is not focused.
 * Also plays the configured notification sound on the same transition.
 *
 * The unfocused-window case is critical: without it, the focused session never
 * becomes unread when the user Cmd+Tabs away, so the dock badge never appears.
 */
export function useUnreadTracking(
	activityMap: Map<string, ActivityState>,
	selectedId: string | null,
	windowFocusedRef: React.RefObject<boolean>,
	setUnreadSessions: React.Dispatch<React.SetStateAction<Set<string>>>,
): void {
	const prevActivityRef = useRef<Map<string, ActivityState>>(new Map());
	// Track which ids have already been marked unread for the current waiting
	// transition so a strict-mode replayed effect doesn't double-fire
	// `play_sound`. Cleared when the id leaves waiting.
	const soundFiredRef = useRef<Set<string>>(new Set());
	useEffect(() => {
		const prev = prevActivityRef.current;
		for (const [id, state] of activityMap) {
			if (
				state === "waiting" &&
				prev.get(id) === "computing" &&
				(id !== selectedId || !windowFocusedRef.current) &&
				!soundFiredRef.current.has(id)
			) {
				soundFiredRef.current.add(id);
				setUnreadSessions((s) => {
					if (s.has(id)) {
						return s;
					}
					return new Set(s).add(id);
				});
				if (readBool(StorageKeys.notifSoundEnabled, true)) {
					const soundPath = readString(StorageKeys.notifSoundPath, "");
					if (soundPath) {
						invoke("play_sound", { path: soundPath }).catch(() => {});
					}
				}
			}
			// Clear the sound-fired flag once the session leaves waiting so the
			// next computing→waiting cycle can fire again.
			if (state !== "waiting") {
				soundFiredRef.current.delete(id);
			}
		}
		prevActivityRef.current = new Map(activityMap);
	}, [activityMap, selectedId, windowFocusedRef, setUnreadSessions]);
}
