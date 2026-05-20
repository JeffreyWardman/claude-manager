import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import { matchPendingSession } from "../sidebarUtils";
import type { ClaudeSession, PendingPty } from "../types";

/** Give up polling for a pending PTY's JSONL after this long. Claude usually
 * writes its session file within a few seconds; 30s covers slow disks and a
 * paranoid margin without leaving an orphan polling forever. */
const PENDING_MATCH_TIMEOUT_MS = 30_000;

/**
 * Match a newly-spawned PTY (referenced by `pendingPty.tmpId`) to a real
 * Claude session UUID as soon as the backend writes the JSONL, then call
 * `pty_rekey` to atomically swap the event-channel prefix and clear
 * `pendingPty`.
 *
 * Matching logic:
 * 1. Filter `sessions` to ones that didn't exist when the PTY was spawned.
 * 2. Strict cwd-equality match first.
 * 3. Tilde fallback: if the user typed `~/foo`, the backend expands it; match
 *    on the cwd tail (only when exactly one new session's cwd ends with the
 *    tail, to avoid `/a/b/foo` vs `/c/d/foo` collisions).
 * 4. Until a match is found, refresh every 200ms — give up after
 *    `PENDING_MATCH_TIMEOUT_MS` and kill the orphan PTY.
 *
 * On rekey rejection (backend says "no entry under id"), the PTY is gone —
 * surrender by clearing pending state so the effect doesn't loop.
 */
export function usePendingRekey(
	pendingPty: PendingPty | null,
	sessions: ClaudeSession[],
	refresh: () => void,
	setPendingPty: React.Dispatch<React.SetStateAction<PendingPty | null>>,
	setStandaloneSelectedId: React.Dispatch<React.SetStateAction<string | null>>,
): void {
	// Track in-flight rekeys per tmpId so the resolution of a stale rekey
	// (after pendingPty has been swapped to a newer spawn) can't clear the
	// flag for the new in-flight rekey.
	const inFlightRef = useRef<Set<string>>(new Set());
	// Time at which each tmpId started pending; used to enforce the give-up
	// timeout. Survives sessions[] updates that re-run the effect.
	const startedAtRef = useRef<Map<string, number>>(new Map());
	useEffect(() => {
		if (!pendingPty) {
			return;
		}
		if (!startedAtRef.current.has(pendingPty.tmpId)) {
			startedAtRef.current.set(pendingPty.tmpId, Date.now());
		}
		const real = matchPendingSession(pendingPty.cwd, pendingPty.existingIds, sessions);
		if (real) {
			if (inFlightRef.current.has(pendingPty.tmpId)) {
				return;
			}
			inFlightRef.current.add(pendingPty.tmpId);
			const realId = real.session_id;
			const expectedTmpId = pendingPty.tmpId;
			invoke("pty_rekey", { from: expectedTmpId, to: realId })
				.then(() => {
					inFlightRef.current.delete(expectedTmpId);
					startedAtRef.current.delete(expectedTmpId);
					setStandaloneSelectedId((cur) => (cur === expectedTmpId ? realId : cur));
					setPendingPty((cur) => (cur?.tmpId === expectedTmpId ? null : cur));
				})
				.catch((err) => {
					console.error(err);
					inFlightRef.current.delete(expectedTmpId);
					startedAtRef.current.delete(expectedTmpId);
					// Rekey failed (e.g. target id already in use); the temp PTY is
					// orphaned — nothing subscribes to pty-data-${expectedTmpId} anymore.
					// Kill it so the backend reader thread can exit.
					invoke("pty_kill", { id: expectedTmpId }).catch(console.error);
					setPendingPty((cur) => (cur?.tmpId === expectedTmpId ? null : cur));
					setStandaloneSelectedId((cur) => (cur === expectedTmpId ? null : cur));
				});
			return;
		}
		const expiredId = pendingPty.tmpId;
		const startedAt = startedAtRef.current.get(expiredId) ?? Date.now();
		const remainingMs = Math.max(0, PENDING_MATCH_TIMEOUT_MS - (Date.now() - startedAt));
		const poll = setInterval(refresh, 200);
		const giveUp = setTimeout(() => {
			// Claude never wrote its JSONL (failed silently before file creation).
			// Kill the temp PTY rather than polling forever. setTimeout is the
			// authoritative deadline — the effect may not re-run between renders
			// if `refresh` returns the same sessions reference.
			console.error(
				`Pending PTY ${expiredId} did not match a session within ${PENDING_MATCH_TIMEOUT_MS}ms; killing.`,
			);
			startedAtRef.current.delete(expiredId);
			invoke("pty_kill", { id: expiredId }).catch(console.error);
			setPendingPty((cur) => (cur?.tmpId === expiredId ? null : cur));
			setStandaloneSelectedId((cur) => (cur === expiredId ? null : cur));
		}, remainingMs);
		return () => {
			clearInterval(poll);
			clearTimeout(giveUp);
		};
	}, [sessions, pendingPty, refresh, setPendingPty, setStandaloneSelectedId]);
}
