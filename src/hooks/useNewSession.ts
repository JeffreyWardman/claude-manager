import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { readBool, StorageKeys } from "../storage";
import type { ClaudeSession, PendingPty } from "../types";

export interface UseNewSessionArgs {
	configDirRef: React.RefObject<string>;
	refresh: () => void;
	sessionsRef: React.RefObject<ClaudeSession[]>;
	setStandaloneSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
}

export interface NewSession {
	pendingPty: PendingPty | null;
	setPendingPty: React.Dispatch<React.SetStateAction<PendingPty | null>>;
	handleNewSession: (cwd: string) => void;
}

/**
 * Owns the "new-session" PTY-spawn flow:
 *
 * - `pendingPty` is the temp id + cwd + snapshot of existing ids used to
 *   match the new session to its real UUID once Claude writes the JSONL.
 * - `pendingPtyRef` mirrors the latest value for use inside stable callbacks
 *   without invalidating them on every spawn.
 * - `handleNewSession(cwd)` tears down any prior unmatched spawn before
 *   spawning a new one (rapid second-click protection); rolls back state on
 *   spawn failure.
 */
export function useNewSession(args: UseNewSessionArgs): NewSession {
	const { configDirRef, refresh, sessionsRef, setStandaloneSelectedId } = args;
	const [pendingPty, setPendingPty] = useState<PendingPty | null>(null);
	// Mirror in an effect rather than during render — render-phase ref writes
	// are unsound under React 19 concurrent rendering (discarded renders can
	// leave the ref out of sync with committed state).
	const pendingPtyRef = useRef<PendingPty | null>(null);
	useEffect(() => {
		pendingPtyRef.current = pendingPty;
	}, [pendingPty]);

	const handleNewSession = useCallback(
		(cwd: string) => {
			const prevPending = pendingPtyRef.current;
			if (prevPending) {
				invoke("pty_kill", { id: prevPending.tmpId }).catch(console.error);
			}
			const tmpId = `new-${Date.now()}`;
			const skipPermissions = readBool(StorageKeys.skipPermissions, false);
			const existingIds = new Set(sessionsRef.current.map((s) => s.session_id));
			setPendingPty({ tmpId, cwd, existingIds });
			setStandaloneSelectedId(tmpId);

			invoke("pty_spawn", {
				id: tmpId,
				cwd,
				rows: 24,
				cols: 80,
				resume: false,
				cmd: null,
				skipPermissions,
				configDir: configDirRef.current,
			})
				.then(() => refresh())
				.catch((err) => {
					console.error(err);
					setPendingPty((prev) => (prev?.tmpId === tmpId ? null : prev));
					setStandaloneSelectedId((prev) => (prev === tmpId ? null : prev));
				});
		},
		[configDirRef, refresh, sessionsRef, setStandaloneSelectedId],
	);

	return { pendingPty, setPendingPty, handleNewSession };
}
