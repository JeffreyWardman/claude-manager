import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PendingPty } from "../types";

/** How long to wait for `pty-exit-{id}` after pty_kill before assuming the
 *  event got lost (vanished-entry race) and clearing reloadingIdsRef ourselves. */
const RELOAD_FLAG_TIMEOUT_MS = 2_000;

export interface UseReloadActiveSessionsArgs {
	alivePtys: Set<string>;
	pendingPty: PendingPty | null;
	reloadingIdsRef: React.RefObject<Set<string>>;
}

export interface ReloadActiveSessions {
	reloadActiveSessions: () => void;
	reloadVersions: Record<string, number>;
	aliveSessionCount: number;
}

/**
 * Bundles the "reload all active sessions" flow: tears down every alive PTY
 * (except a pending temp one), then bumps the `reloadVersions[id]` counter so
 * TerminalPane consumers keyed on it remount and respawn.
 *
 * `reloadingIdsRef` is shared with `handlePtyExit` upstream — it must skip
 * slot-nulling for ids that are mid-reload so the user's group layout is
 * preserved across the kill/respawn cycle.
 */
export function useReloadActiveSessions(args: UseReloadActiveSessionsArgs): ReloadActiveSessions {
	const { alivePtys, pendingPty, reloadingIdsRef } = args;
	const [reloadVersions, setReloadVersions] = useState<Record<string, number>>({});
	// Skip ids already mid-reload so a double-click doesn't kill+respawn twice.
	const inFlightRef = useRef<Set<string>>(new Set());
	// Per-id safety-net timeouts; a fresh reload for the same id must clear
	// the prior timeout before scheduling its own, otherwise the stale timer
	// fires during the new cycle and clears reloadingIdsRef out from under
	// handlePtyExit.
	const safetyTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
	useEffect(() => {
		const timeouts = safetyTimeoutsRef.current;
		return () => {
			// Clear pending safety-net timeouts on unmount so their fire-and-mutate
			// callbacks can't run against a dead reloadingIdsRef.
			for (const handle of timeouts.values()) {
				clearTimeout(handle);
			}
			timeouts.clear();
		};
	}, []);

	const reloadActiveSessions = useCallback(() => {
		const skipId = pendingPty?.tmpId;
		const ids = Array.from(alivePtys).filter((id) => id !== skipId && !inFlightRef.current.has(id));
		if (ids.length === 0) {
			return;
		}
		for (const id of ids) {
			reloadingIdsRef.current.add(id);
			inFlightRef.current.add(id);
		}
		Promise.allSettled(ids.map((id) => invoke("pty_kill", { id }))).then((results) => {
			const succeeded: string[] = [];
			results.forEach((result, i) => {
				const id = ids[i];
				if (result.status === "rejected") {
					// Failed kill leaves the id flagged forever otherwise.
					console.error(result.reason);
					reloadingIdsRef.current.delete(id);
				} else {
					succeeded.push(id);
				}
			});
			// Only bump reload versions for ids whose kill actually succeeded —
			// otherwise we'd remount + respawn TerminalPanes whose backend entry
			// is still live, leaking an extra PTY per failed kill.
			if (succeeded.length > 0) {
				setReloadVersions((prev) => {
					const next = { ...prev };
					for (const id of succeeded) {
						next[id] = (next[id] ?? 0) + 1;
					}
					return next;
				});
			}
			for (const id of ids) {
				inFlightRef.current.delete(id);
			}
			// Safety net: if `pty-exit-{id}` never arrives (vanished-entry race
			// where the child died before our kill landed), drain reloadingIdsRef
			// after a delay. Tauri does not guarantee ordering of IPC reply vs
			// event delivery, so we MUST NOT drain in the synchronous .then —
			// that would race a still-pending pty-exit event and let
			// handlePtyExit null the group slot.
			//
			// Scheduling per-id: a fresh reload for the same id (e.g. user
			// clicks twice with a gap > 2s) cancels the prior timeout first so
			// the new cycle's window is full duration, not interrupted by the
			// stale timer.
			for (const id of ids) {
				const prior = safetyTimeoutsRef.current.get(id);
				if (prior) {
					clearTimeout(prior);
				}
				const handle = setTimeout(() => {
					reloadingIdsRef.current.delete(id);
					safetyTimeoutsRef.current.delete(id);
				}, RELOAD_FLAG_TIMEOUT_MS);
				safetyTimeoutsRef.current.set(id, handle);
			}
		});
	}, [alivePtys, pendingPty, reloadingIdsRef]);

	const aliveSessionCount = useMemo(
		() => Array.from(alivePtys).filter((id) => id !== pendingPty?.tmpId).length,
		[alivePtys, pendingPty],
	);

	return { reloadActiveSessions, reloadVersions, aliveSessionCount };
}
