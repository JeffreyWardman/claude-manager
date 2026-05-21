import { invoke } from "@tauri-apps/api/core";
import type { ClaudeSession } from "./types";

export const isWindows = navigator.platform?.toLowerCase().includes("win") ?? false;

export function formatCwd(cwd: string): string {
	if (isWindows) {
		return cwd.replace(/^[A-Z]:\\Users\\[^\\]+/i, "~");
	}
	return cwd.replace(/^\/([Uu]sers|home)\/[^/]+/, "~");
}

export function pathBasename(filepath: string): string {
	const trimmed = filepath.replace(/[\\/]+$/, "");
	// `.split()` always returns at least one element, so `.pop()` only returns
	// undefined on the empty-string case — but we keep the fallback for type safety.
	/* v8 ignore next */
	return trimmed.split(/[\\/]/).pop() ?? "";
}

export function sessionDisplayName(session: ClaudeSession): string {
	return session.display_name || `${session.project_name}-${session.session_id.slice(0, 5)}`;
}

/**
 * Default modal backdrop. `paddingTop` is a viewport-anchor offset (not a
 * spacing-scale value): it places the dialog below the macOS title bar
 * region so the drag region stays grabbable behind the modal. Consumers
 * that prefer a different anchor override `paddingTop` (Settings uses 0,
 * CommandPalette / ConversationSearch use `"12vh"`).
 */
export const modalBackdropStyle = {
	position: "fixed" as const,
	inset: 0,
	display: "flex",
	alignItems: "flex-start" as const,
	justifyContent: "center" as const,
	paddingTop: 128,
	background: "rgba(0,0,0,0.6)",
	zIndex: 1000,
	backdropFilter: "blur(4px)",
};

export const modalDialogStyle = {
	width: 560,
	background: "var(--bg-sidebar)",
	border: "1px solid var(--border)",
	borderRadius: 8,
	overflow: "hidden" as const,
	boxShadow: "0 24px 48px rgba(0,0,0,0.6)",
};

/**
 * Strip C0 and C1 control characters (< 0x20, 0x7F-0x9F) from a rename string.
 * Safe to inject into a PTY as `/rename <name>` without smuggling escape
 * sequences, DEL, or CSI-via-C1 (0x9B). Code points >= 0xA0 (printable
 * Latin-1 supplement onward) pass through unchanged.
 */
export function sanitizeRenameText(name: string): string {
	return [...name]
		.filter((c) => {
			const cc = c.charCodeAt(0);
			return cc >= 0x20 && (cc < 0x7f || cc >= 0xa0);
		})
		.join("");
}

/**
 * Send a `/rename <safeName>` command to a session's PTY and clear the
 * `pending_rename` flag. Used by the inline rename UI and the
 * computing→waiting flush path.
 */
export async function sendRenameToPty(sessionId: string, name: string): Promise<void> {
	const safe = sanitizeRenameText(name);
	await invoke("pty_write", {
		id: sessionId,
		data: Array.from(new TextEncoder().encode(`/rename ${safe}\r`)),
	});
	await invoke("clear_pending_rename", { sessionId });
}

export function defaultShell(): string {
	const platform = navigator.platform?.toLowerCase() ?? "";
	if (platform.includes("win")) {
		return "powershell";
	}
	if (platform.includes("mac")) {
		return "/bin/zsh";
	}
	return "/bin/bash";
}

export const noAutocorrect = {
	autoCorrect: "off",
	autoCapitalize: "off",
	spellCheck: false,
} as const;

/**
 * Parse a Tauri window label into a 1-based window number. Label `"main"` is
 * the original app window (1); subsequent windows use `"main-N-{timestamp}"`.
 */
export function parseWindowNumber(label: string): number {
	if (label === "main") {
		return 1;
	}
	const match = label.match(/^main-(\d+)-/);
	return match ? Number.parseInt(match[1], 10) : 1;
}

/**
 * Format a unix millisecond timestamp as a short relative-time string:
 * `now`, `Xm`, `Xh`, or `Xd`. Used for sidebar last-active labels.
 */
export function timeAgo(ms: number, now: number = Date.now()): string {
	const diff = now - ms;
	// Future-dated timestamps (clock skew) render as "now" rather than e.g. "-3m".
	if (diff < 0) {
		return "now";
	}
	const mins = Math.floor(diff / 60_000);
	if (mins < 1) {
		return "now";
	}
	if (mins < 60) {
		return `${mins}m`;
	}
	const hrs = Math.floor(mins / 60);
	if (hrs < 24) {
		return `${hrs}h`;
	}
	return `${Math.floor(hrs / 24)}d`;
}
