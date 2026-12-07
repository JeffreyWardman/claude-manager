import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { groupedSessionIds } from "../groupOps";
import { loadGroups } from "../storage";
import type { ClaudeSession } from "../types";

const POLL_INTERVAL = 3000;

interface UseSessionsResult {
	sessions: ClaudeSession[];
	loading: boolean;
	refresh: () => Promise<void>;
}

export function useSessions(configDir: string, maxSessions: number): UseSessionsResult {
	const [sessions, setSessions] = useState<ClaudeSession[]>([]);
	const [loading, setLoading] = useState(true);
	// Tracks the latest committed `configDir` so an in-flight invoke that was
	// issued against the PREVIOUS profile can't clobber the fresh profile's
	// sessions when the user switches mid-flight. Mirrored via useEffect for
	// React 19 concurrent-mode safety (render-phase ref writes can desync
	// from committed state under discarded renders).
	const latestConfigDirRef = useRef(configDir);
	useEffect(() => {
		latestConfigDirRef.current = configDir;
	}, [configDir]);

	const refresh = useCallback(async () => {
		const issuedAgainst = configDir;
		try {
			const result = await invoke<ClaudeSession[]>("get_sessions", {
				configDir: issuedAgainst,
				maxSessions,
				// Grouped sessions are exempt from the backend cap — otherwise
				// older offline ones fall off the list and the group prune in
				// App.tsx drops them. Read from storage (not App state) so the
				// ids always match the profile this request is issued against.
				keepIds: groupedSessionIds(loadGroups(issuedAgainst)),
			});
			if (issuedAgainst !== latestConfigDirRef.current) {
				// Profile switched while we were awaiting — drop the result.
				return;
			}
			setSessions(result);
		} catch (err) {
			console.error("get_sessions failed:", err);
		} finally {
			if (issuedAgainst === latestConfigDirRef.current) {
				setLoading(false);
			}
		}
	}, [configDir, maxSessions]);

	useEffect(() => {
		// Profile switched (refresh callback identity changed) — flip back to
		// loading until the new profile's data arrives. Consumers (e.g. the
		// group-prune effect in App.tsx) gate destructive logic on this so
		// they don't operate against stale sessions of the previous profile.
		setLoading(true);
		refresh();
		const interval = setInterval(refresh, POLL_INTERVAL);
		let cancelled = false;
		let unlisten: (() => void) | null = null;
		listen("sessions-changed", () => {
			refresh();
		}).then((fn) => {
			if (cancelled) {
				fn();
			} else {
				unlisten = fn;
			}
		});
		return () => {
			cancelled = true;
			clearInterval(interval);
			unlisten?.();
		};
	}, [refresh]);

	return { sessions, loading, refresh };
}
