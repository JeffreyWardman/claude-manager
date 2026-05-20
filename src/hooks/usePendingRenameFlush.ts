import { useEffect, useRef } from "react";
import type { ClaudeSession } from "../types";
import { sendRenameToPty } from "../utils";
import type { ActivityState } from "./usePtyActivity";

/**
 * When a session with a `pending_rename` transitions to `waiting`, send the
 * `/rename <name>` slash command to its PTY and clear the pending flag.
 *
 * Renames queued during `computing` are deferred until the session is idle so
 * the slash command doesn't end up mid-stream of Claude's output.
 */
export function usePendingRenameFlush(
	activityMap: Map<string, ActivityState>,
	sessions: ClaudeSession[],
	alivePtys: Set<string>,
	refresh: () => void,
): void {
	const prevActivityRef = useRef<Map<string, ActivityState>>(new Map());
	useEffect(() => {
		const prev = prevActivityRef.current;
		for (const session of sessions) {
			const prevState = prev.get(session.session_id);
			const currState = activityMap.get(session.session_id);
			if (
				currState === "waiting" &&
				prevState !== "waiting" &&
				session.pending_rename &&
				alivePtys.has(session.session_id)
			) {
				sendRenameToPty(session.session_id, session.pending_rename)
					.then(() => refresh())
					.catch(console.error);
			}
		}
		prevActivityRef.current = new Map(activityMap);
	}, [activityMap, sessions, refresh, alivePtys]);
}
