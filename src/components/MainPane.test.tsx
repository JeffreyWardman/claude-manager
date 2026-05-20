import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClaudeSession } from "../types";
import { MainPane } from "./MainPane";

vi.mock("./TerminalPane", () => ({
	TerminalPane: (props: { ptyId: string; cmd?: string }) => (
		<div data-testid={`terminal-${props.ptyId}`} data-cmd={props.cmd ?? ""} />
	),
}));

const memStore = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
	value: {
		getItem: (k: string) => memStore.get(k) ?? null,
		setItem: (k: string, v: string) => {
			memStore.set(k, String(v));
		},
		removeItem: (k: string) => {
			memStore.delete(k);
		},
		clear: () => memStore.clear(),
		get length() {
			return memStore.size;
		},
		key: (i: number) => Array.from(memStore.keys())[i] ?? null,
	},
	configurable: true,
});

function makeSession(over: Partial<ClaudeSession> = {}): ClaudeSession {
	return {
		pid: 123,
		session_id: "s1",
		cwd: "/x",
		project_name: "proj",
		started_at: 0,
		last_modified: 0,
		status: "active",
		display_name: "My Session",
		git_branch: null,
		pending_rename: null,
		message_count: 0,
		...over,
	};
}

beforeEach(() => {
	memStore.clear();
});

afterEach(() => {
	memStore.clear();
});

describe("MainPane - empty state", () => {
	test("renders empty placeholder when session is null", () => {
		render(<MainPane session={null} />);
		expect(screen.getByText("Select a session")).toBeTruthy();
	});

	test("empty state shows the new-session keyboard hint", () => {
		render(<MainPane session={null} />);
		expect(screen.getByText(/⌘T to start a new session/)).toBeTruthy();
	});
});

describe("MainPane - header", () => {
	test("renders session display name and cwd", () => {
		render(<MainPane session={makeSession({ display_name: "Hello" })} />);
		expect(screen.getByText("Hello")).toBeTruthy();
	});

	test("shows pid in the meta line when pid > 0", () => {
		render(<MainPane session={makeSession({ pid: 99 })} />);
		expect(screen.getByText(/pid 99/)).toBeTruthy();
	});

	test("omits pid suffix when pid is 0", () => {
		render(<MainPane session={makeSession({ pid: 0 })} />);
		expect(screen.queryByText(/pid/)).toBeNull();
	});

	test("renders all three view tabs", () => {
		render(<MainPane session={makeSession()} />);
		expect(screen.getByRole("tab", { name: "CLAUDE" })).toBeTruthy();
		expect(screen.getByRole("tab", { name: "TERMINAL" })).toBeTruthy();
		expect(screen.getByRole("tab", { name: "Split view" })).toBeTruthy();
	});

	test("CLAUDE tab is selected by default", () => {
		render(<MainPane session={makeSession()} />);
		expect(screen.getByRole("tab", { name: "CLAUDE" }).getAttribute("aria-selected")).toBe("true");
	});
});

describe("MainPane - view switching", () => {
	test("clicking TERMINAL switches to shell-only view", () => {
		render(<MainPane session={makeSession()} />);
		fireEvent.click(screen.getByRole("tab", { name: "TERMINAL" }));
		expect(screen.queryByTestId("terminal-s1")).toBeNull();
		expect(screen.getByTestId("terminal-s1-shell")).toBeTruthy();
	});

	test("clicking Split view shows both terminals", () => {
		render(<MainPane session={makeSession()} />);
		fireEvent.click(screen.getByRole("tab", { name: "Split view" }));
		expect(screen.getByTestId("terminal-s1")).toBeTruthy();
		expect(screen.getByTestId("terminal-s1-shell")).toBeTruthy();
	});

	test("clicking Split view again toggles back to CLAUDE-only", () => {
		render(<MainPane session={makeSession()} />);
		fireEvent.click(screen.getByRole("tab", { name: "Split view" }));
		fireEvent.click(screen.getByRole("tab", { name: "Split view" }));
		expect(screen.getByTestId("terminal-s1")).toBeTruthy();
		expect(screen.queryByTestId("terminal-s1-shell")).toBeNull();
	});

	test("tab hover changes its color", () => {
		render(<MainPane session={makeSession()} />);
		const terminalTab = screen.getByRole("tab", { name: "TERMINAL" });
		fireEvent.mouseEnter(terminalTab);
		expect(terminalTab.style.color).toBe("var(--text-secondary)");
		fireEvent.mouseLeave(terminalTab);
		expect(terminalTab.style.color).toBe("var(--text-muted)");
	});

	test("active CLAUDE tab keeps secondary color on mouseleave", () => {
		render(<MainPane session={makeSession()} />);
		const claudeTab = screen.getByRole("tab", { name: "CLAUDE" });
		fireEvent.mouseEnter(claudeTab);
		fireEvent.mouseLeave(claudeTab);
		expect(claudeTab.style.color).toBe("var(--text-secondary)");
	});

	test("split tab hover/leave updates color", () => {
		render(<MainPane session={makeSession()} />);
		const splitTab = screen.getByRole("tab", { name: "Split view" });
		fireEvent.mouseEnter(splitTab);
		expect(splitTab.style.color).toBe("var(--text-secondary)");
		fireEvent.mouseLeave(splitTab);
		expect(splitTab.style.color).toBe("var(--text-muted)");
	});
});

describe("MainPane - grid mode", () => {
	test("when gridSlotIdx is set, header carries drag attributes", () => {
		render(<MainPane session={makeSession()} gridSlotIdx={2} />);
		const header = document.querySelector('[data-drag="pane"]');
		expect(header).toBeTruthy();
		expect(header?.getAttribute("data-drag-idx")).toBe("2");
	});

	test("close button appears when onGridClose is provided", () => {
		const onClose = vi.fn();
		render(<MainPane session={makeSession()} gridSlotIdx={0} onGridClose={onClose} />);
		fireEvent.click(screen.getByRole("button", { name: "Remove from grid" }));
		expect(onClose).toHaveBeenCalled();
	});

	test("close button hover/leave updates color", () => {
		render(<MainPane session={makeSession()} gridSlotIdx={0} onGridClose={() => {}} />);
		const btn = screen.getByRole("button", { name: "Remove from grid" });
		fireEvent.mouseEnter(btn);
		expect(btn.style.color).toBe("var(--text-secondary)");
		fireEvent.mouseLeave(btn);
		expect(btn.style.color).toBe("var(--text-very-muted)");
	});

	test("non-grid pane uses fallback display_name label when display_name empty", () => {
		render(<MainPane session={makeSession({ display_name: "" })} gridSlotIdx={0} />);
		const header = document.querySelector('[data-drag="pane"]');
		expect(header?.getAttribute("data-drag-label")).toBe("proj");
	});
});

describe("MainPane - unread tint", () => {
	test("isUnread shows the inset shadow on outer container", () => {
		const unread = new Set(["s1"]);
		const { container } = render(<MainPane session={makeSession()} unreadSessions={unread} />);
		const outer = container.firstElementChild as HTMLElement;
		expect(outer.style.boxShadow).toContain("status-unread");
	});

	test("isUnread shows the absolute tint overlay", () => {
		const unread = new Set(["s1"]);
		render(<MainPane session={makeSession()} unreadSessions={unread} />);
		const overlays = document.querySelectorAll('[aria-hidden="true"]');
		const hasOverlay = Array.from(overlays).some((el) =>
			(el as HTMLElement).style.background?.includes("status-unread"),
		);
		expect(hasOverlay).toBe(true);
	});
});

describe("MainPane - shell selection", () => {
	test("uses defaultShell helper when storage key empty", () => {
		render(<MainPane session={makeSession()} />);
		fireEvent.click(screen.getByRole("tab", { name: "TERMINAL" }));
		const shell = screen.getByTestId("terminal-s1-shell") as HTMLElement;
		expect(shell.getAttribute("data-cmd")).toBeTruthy();
	});

	test("uses configured shell from localStorage when set", () => {
		memStore.set("default-shell", "/bin/fish");
		render(<MainPane session={makeSession()} />);
		fireEvent.click(screen.getByRole("tab", { name: "TERMINAL" }));
		const shell = screen.getByTestId("terminal-s1-shell") as HTMLElement;
		expect(shell.getAttribute("data-cmd")).toBe("/bin/fish");
	});
});
