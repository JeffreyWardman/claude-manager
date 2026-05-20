import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { ClaudeSession, PaneGroup } from "../types";

export interface SessionRename {
	id: string | null;
	value: string;
	inputRef: RefObject<HTMLInputElement | null>;
	start: (session: ClaudeSession) => void;
	cancel: () => void;
	setValue: (next: string) => void;
}

export interface GroupRename {
	id: string | null;
	value: string;
	inputRef: RefObject<HTMLInputElement | null>;
	start: (group: PaneGroup) => void;
	cancel: () => void;
	setValue: (next: string) => void;
}

export interface RenameState {
	session: SessionRename;
	group: GroupRename;
	/** True when any rename input is currently open. */
	anyOpen: boolean;
}

/**
 * Bundles session/group inline-rename state. The actual commit logic stays
 * with the caller because it needs `invoke`, `activityMap`, and `onRefresh`
 * — but state, refs, focus-on-mount, start, and cancel all live here.
 */
export function useRenameState(): RenameState {
	const [sessionRenameId, setSessionRenameId] = useState<string | null>(null);
	const [sessionRenameValue, setSessionRenameValue] = useState("");
	const sessionInputRef = useRef<HTMLInputElement>(null);

	const [groupRenameId, setGroupRenameId] = useState<string | null>(null);
	const [groupRenameValue, setGroupRenameValue] = useState("");
	const groupInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (sessionRenameId && sessionInputRef.current) {
			sessionInputRef.current.focus();
			sessionInputRef.current.select();
		}
	}, [sessionRenameId]);

	useEffect(() => {
		if (groupRenameId && groupInputRef.current) {
			groupInputRef.current.focus();
			groupInputRef.current.select();
		}
	}, [groupRenameId]);

	// Stable references — consumers that wrap the row in `React.memo` (or
	// pass these to deps arrays) should not re-render on every parent render.
	const startSession = useCallback((session: ClaudeSession) => {
		setSessionRenameId(session.session_id);
		setSessionRenameValue(session.display_name ?? session.project_name);
	}, []);
	const cancelSession = useCallback(() => setSessionRenameId(null), []);
	const startGroup = useCallback((group: PaneGroup) => {
		setGroupRenameId(group.id);
		setGroupRenameValue(group.name);
	}, []);
	const cancelGroup = useCallback(() => setGroupRenameId(null), []);

	return {
		session: {
			id: sessionRenameId,
			value: sessionRenameValue,
			inputRef: sessionInputRef,
			start: startSession,
			cancel: cancelSession,
			setValue: setSessionRenameValue,
		},
		group: {
			id: groupRenameId,
			value: groupRenameValue,
			inputRef: groupInputRef,
			start: startGroup,
			cancel: cancelGroup,
			setValue: setGroupRenameValue,
		},
		anyOpen: sessionRenameId !== null || groupRenameId !== null,
	};
}
