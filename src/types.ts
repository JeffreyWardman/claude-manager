export type SessionStatus = "active" | "offline";
export type PaneLayout =
	| "1x1"
	| "2x1"
	| "1x2"
	| "2x2"
	| "3x1"
	| "1x3"
	| "3x2"
	| "2x3"
	| "2+1"
	| "1+2"
	| "3+1"
	| "1+3";

export interface PaneGroup {
	id: string;
	name: string;
	layout: PaneLayout;
	slots: (string | null)[];
	colRatios?: number[];
	rowRatios?: number[];
}

export interface ClaudeSession {
	pid: number;
	session_id: string;
	cwd: string;
	project_name: string;
	started_at: number;
	last_modified: number;
	status: SessionStatus;
	display_name: string | null;
	git_branch: string | null;
	pending_rename: string | null;
	message_count: number;
}

export interface Profile {
	id: string;
	name: string;
	path: string;
	hidden: boolean;
}

/**
 * Spawned-but-not-yet-discovered PTY. Tracked while `useNewSession` waits for
 * the backend to write the JSONL so the temp id can be rekeyed to the real
 * session UUID. Shared shape used by `App`, `useNewSession`,
 * `usePendingRekey`, and `useReloadActiveSessions`.
 */
export interface PendingPty {
	tmpId: string;
	cwd: string;
	existingIds: Set<string>;
}
