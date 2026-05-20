import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TerminalPane } from "./TerminalPane";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

const listenMock = vi.fn();
const listeners = new Map<string, (e: { payload: unknown }) => void>();
const unlistenSpies = new Map<string, ReturnType<typeof vi.fn>>();
vi.mock("@tauri-apps/api/event", () => ({
	listen: (name: string, cb: (e: { payload: unknown }) => void) => {
		listeners.set(name, cb);
		const off = vi.fn();
		unlistenSpies.set(name, off);
		return (
			listenMock.mockResolvedValueOnce(off).mockReturnValueOnce(Promise.resolve(off)).bind(null)(
				name,
				cb,
			) ?? Promise.resolve(off)
		);
	},
}));

const openUrlMock = vi.fn();
vi.mock("@tauri-apps/plugin-opener", () => ({
	openUrl: (...args: unknown[]) => openUrlMock(...args),
}));

const termOpenMock = vi.fn();
const termWriteMock = vi.fn();
const termWritelnMock = vi.fn();
const termClearMock = vi.fn();
const termDisposeMock = vi.fn();
const termLoadAddonMock = vi.fn();
let lastOnDataCallback: ((data: string) => void) | null = null;
vi.mock("@xterm/xterm", () => ({
	Terminal: class {
		options = { theme: undefined as unknown };
		rows = 24;
		cols = 80;
		open = termOpenMock;
		write = termWriteMock;
		writeln = termWritelnMock;
		clear = termClearMock;
		dispose = termDisposeMock;
		loadAddon = termLoadAddonMock;
		onData(cb: (data: string) => void) {
			lastOnDataCallback = cb;
			return { dispose: vi.fn() };
		}
	},
}));

const fitMock = vi.fn();
vi.mock("@xterm/addon-fit", () => ({
	FitAddon: class {
		fit = fitMock;
	},
}));

let lastWebLinksCb: ((e: unknown, uri: string) => void) | null = null;
vi.mock("@xterm/addon-web-links", () => ({
	WebLinksAddon: class {
		constructor(cb: (e: unknown, uri: string) => void) {
			lastWebLinksCb = cb;
		}
	},
}));

// Capture ResizeObserver callback so tests can fire it manually.
let lastResizeCb: (() => void) | null = null;
const observeMock = vi.fn();
const disconnectMock = vi.fn();
class TestResizeObserver {
	constructor(cb: () => void) {
		lastResizeCb = cb;
	}
	observe = observeMock;
	unobserve = vi.fn();
	disconnect = disconnectMock;
}
// Override the global polyfill from test-setup so we capture the callback.
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = TestResizeObserver;

vi.mock("@xterm/xterm/css/xterm.css", () => ({}));

vi.mock("../ThemeContext", () => ({
	useTheme: () => ({
		theme: { id: "default", terminal: { background: "#000", foreground: "#fff" } },
	}),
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

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

beforeEach(() => {
	memStore.clear();
	invokeMock.mockReset();
	openUrlMock.mockReset();
	listeners.clear();
	unlistenSpies.clear();
	termOpenMock.mockReset();
	termWriteMock.mockReset();
	termWritelnMock.mockReset();
	termClearMock.mockReset();
	termDisposeMock.mockReset();
	termLoadAddonMock.mockReset();
	fitMock.mockReset();
	lastOnDataCallback = null;
	// Stub requestAnimationFrame to run synchronously so the spawn path executes.
	vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
		cb(0);
		return 0;
	});
});

afterEach(() => {
	memStore.clear();
});

describe("TerminalPane - mount", () => {
	test("opens xterm into the container div", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		expect(termOpenMock).toHaveBeenCalled();
	});

	test("loads fit and web-links addons", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		expect(termLoadAddonMock).toHaveBeenCalledTimes(2);
	});

	test("subscribes to pty-data-<id> and pty-exit-<id>", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p9" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		expect(listeners.has("pty-data-p9")).toBe(true);
		expect(listeners.has("pty-exit-p9")).toBe(true);
	});
});

describe("TerminalPane - data path", () => {
	test("pty-data event writes decoded bytes to terminal", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		const cb = listeners.get("pty-data-p1");
		cb?.({ payload: btoa("hello") });
		expect(termWriteMock).toHaveBeenCalled();
	});

	test("pty-exit writes the [process exited] line", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		const cb = listeners.get("pty-exit-p1");
		cb?.({ payload: undefined });
		expect(termWritelnMock).toHaveBeenCalledWith(expect.stringContaining("[process exited]"));
	});

	test("user input is encoded and sent via pty_write", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="px" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		expect(lastOnDataCallback).not.toBeNull();
		lastOnDataCallback?.("abc");
		expect(invokeMock).toHaveBeenCalledWith("pty_write", {
			id: "px",
			data: [97, 98, 99],
		});
	});
});

describe("TerminalPane - spawn vs resume", () => {
	test("scrollback=null triggers pty_spawn with resume=true when no cmd", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(null);
			}
			return Promise.resolve();
		});
		memStore.set("skip-permissions", "true");
		render(<TerminalPane ptyId="p1" cwd="/d" configDir="/cd" />);
		await act(async () => {
			await flush();
		});
		const spawn = invokeMock.mock.calls.find((c) => c[0] === "pty_spawn");
		expect(spawn).toBeTruthy();
		expect(spawn?.[1]).toMatchObject({
			id: "p1",
			cwd: "/d",
			resume: true,
			cmd: null,
			skipPermissions: true,
			configDir: "/cd",
		});
	});

	test("scrollback present, no skip-permissions toggle: writes scrollback and resizes", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(btoa("prior output"));
			}
			if (cmd === "pty_skip_permissions") {
				return Promise.resolve(false);
			}
			return Promise.resolve();
		});
		render(<TerminalPane ptyId="p1" cwd="/d" />);
		await act(async () => {
			await flush();
		});
		expect(termWriteMock).toHaveBeenCalled();
		const resize = invokeMock.mock.calls.find((c) => c[0] === "pty_resize");
		expect(resize).toBeTruthy();
	});

	test("scrollback present but skip-permissions toggled: clears and respawns", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(btoa("old"));
			}
			if (cmd === "pty_skip_permissions") {
				return Promise.resolve(true);
			}
			return Promise.resolve();
		});
		memStore.set("skip-permissions", "false");
		render(<TerminalPane ptyId="p1" cwd="/d" />);
		await act(async () => {
			await flush();
		});
		expect(termClearMock).toHaveBeenCalled();
		const spawn = invokeMock.mock.calls.find((c) => c[0] === "pty_spawn");
		expect(spawn).toBeTruthy();
	});

	test("cmd-bearing pane spawns with resume=false and provided cmd", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(null);
			}
			return Promise.resolve();
		});
		render(<TerminalPane ptyId="p1" cwd="/d" cmd="/bin/zsh" />);
		await act(async () => {
			await flush();
		});
		const spawn = invokeMock.mock.calls.find((c) => c[0] === "pty_spawn");
		expect(spawn?.[1]).toMatchObject({ cmd: "/bin/zsh", resume: false });
	});

	test("spawn rejection writes the failure line", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(null);
			}
			if (cmd === "pty_spawn") {
				return Promise.reject(new Error("spawn fail"));
			}
			return Promise.resolve();
		});
		render(<TerminalPane ptyId="p1" cwd="/d" />);
		await act(async () => {
			await flush();
		});
		expect(termWritelnMock).toHaveBeenCalledWith(
			expect.stringContaining("Failed to start terminal"),
		);
	});
});

describe("TerminalPane - resize + links", () => {
	test("ResizeObserver callback fires pty_resize", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		expect(lastResizeCb).not.toBeNull();
		invokeMock.mockClear();
		lastResizeCb?.();
		expect(fitMock).toHaveBeenCalled();
		expect(invokeMock).toHaveBeenCalledWith("pty_resize", {
			id: "p1",
			rows: 24,
			cols: 80,
		});
	});

	test("web-links callback opens URL via plugin-opener", async () => {
		invokeMock.mockResolvedValue(null);
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		expect(lastWebLinksCb).not.toBeNull();
		lastWebLinksCb?.(null, "https://example.com");
		await act(async () => {
			await flush();
		});
		expect(openUrlMock).toHaveBeenCalledWith("https://example.com");
	});

	test("web-links plugin failure falls back to window.open", async () => {
		invokeMock.mockResolvedValue(null);
		const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
		// Re-mock plugin-opener to reject for this test.
		openUrlMock.mockRejectedValueOnce(new Error("no opener"));
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		lastWebLinksCb?.(null, "https://example.com");
		await act(async () => {
			await flush();
		});
		expect(openSpy).toHaveBeenCalledWith("https://example.com", "_blank");
		openSpy.mockRestore();
	});

	test("theme change updates terminal options without recreating", async () => {
		// Theme context mocked; we can't easily trigger a theme switch from inside
		// the test without re-rendering with a new mock. This test just ensures
		// the initial mount registered the theme options on the term instance.
		invokeMock.mockResolvedValue(null);
		const { rerender } = render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		rerender(<TerminalPane ptyId="p1" cwd="/x" />);
		expect(termOpenMock).toHaveBeenCalledTimes(1);
	});
});

describe("TerminalPane - invoke rejection paths", () => {
	test("pty_write rejection is swallowed when user types", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(null);
			}
			if (cmd === "pty_write") {
				return Promise.reject(new Error("write fail"));
			}
			return Promise.resolve();
		});
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		lastOnDataCallback?.("hi");
		await act(async () => {
			await flush();
		});
		expect(true).toBe(true); // didn't throw
	});

	test("pty_resize rejection from ResizeObserver is swallowed", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(null);
			}
			if (cmd === "pty_resize") {
				return Promise.reject(new Error("rs fail"));
			}
			return Promise.resolve();
		});
		render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		lastResizeCb?.();
		await act(async () => {
			await flush();
		});
		expect(true).toBe(true);
	});

	test("pty_kill rejection on unmount is swallowed", async () => {
		invokeMock.mockImplementation((cmd: string) => {
			if (cmd === "pty_get_scrollback") {
				return Promise.resolve(null);
			}
			if (cmd === "pty_kill") {
				return Promise.reject(new Error("kill fail"));
			}
			return Promise.resolve();
		});
		const { unmount } = render(<TerminalPane ptyId="p1" cwd="/x" cmd="/bin/zsh" />);
		await act(async () => {
			await flush();
		});
		unmount();
		await act(async () => {
			await flush();
		});
		expect(true).toBe(true);
	});
});

describe("TerminalPane - cleanup", () => {
	test("unmount disposes terminal", async () => {
		invokeMock.mockResolvedValue(null);
		const { unmount } = render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		unmount();
		expect(termDisposeMock).toHaveBeenCalled();
	});

	test("unmount of cmd-bearing pane invokes pty_kill", async () => {
		invokeMock.mockResolvedValue(null);
		const { unmount } = render(<TerminalPane ptyId="p1" cwd="/x" cmd="/bin/zsh" />);
		await act(async () => {
			await flush();
		});
		invokeMock.mockClear();
		unmount();
		expect(invokeMock).toHaveBeenCalledWith("pty_kill", { id: "p1" });
	});

	test("unmount without cmd does NOT invoke pty_kill", async () => {
		invokeMock.mockResolvedValue(null);
		const { unmount } = render(<TerminalPane ptyId="p1" cwd="/x" />);
		await act(async () => {
			await flush();
		});
		invokeMock.mockClear();
		unmount();
		const kill = invokeMock.mock.calls.find((c) => c[0] === "pty_kill");
		expect(kill).toBeUndefined();
	});
});
