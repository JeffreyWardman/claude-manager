import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef } from "react";
import { readBool, StorageKeys } from "../storage";
import { useTheme } from "../ThemeContext";
import "@xterm/xterm/css/xterm.css";

interface Props {
	ptyId: string;
	cwd: string;
	cmd?: string; // if set, spawn this instead of claude (e.g. "/bin/zsh")
	configDir?: string;
}

function b64ToBytes(b64: string): Uint8Array {
	const binary = atob(b64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

export function TerminalPane({ ptyId, cwd, cmd, configDir }: Props) {
	const containerRef = useRef<HTMLDivElement>(null);
	const termRef = useRef<Terminal | null>(null);
	const { theme } = useTheme();

	// Update xterm theme when app theme changes without recreating the terminal
	useEffect(() => {
		if (termRef.current) {
			termRef.current.options.theme = theme.terminal;
		}
	}, [theme]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: theme.terminal & configDir handled separately — including them would destroy the terminal on every theme switch / profile change
	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}

		const term = new Terminal({
			theme: theme.terminal,
			fontFamily: "Menlo, Monaco, 'Courier New', monospace",
			fontSize: 13,
			lineHeight: 1.2,
			cursorBlink: true,
			cursorStyle: "block",
			scrollback: 10000,
			allowProposedApi: true,
		});
		termRef.current = term;

		const fitAddon = new FitAddon();
		const webLinksAddon = new WebLinksAddon((_event, uri) => {
			import("@tauri-apps/plugin-opener")
				.then(({ openUrl }) => openUrl(uri))
				.catch(() => {
					window.open(uri, "_blank");
				});
		});
		term.loadAddon(fitAddon);
		term.loadAddon(webLinksAddon);
		term.open(container);

		// Declared before listen() so the registered callbacks can early-out if
		// the component unmounts before `unlistenDataPromise.then(fn => fn())`
		// completes — writing to a disposed terminal throws.
		let cancelled = false;

		const unlistenDataPromise = listen<string>(`pty-data-${ptyId}`, (e) => {
			if (cancelled) {
				return;
			}
			term.write(b64ToBytes(e.payload));
		});

		const unlistenExitPromise = listen<void>(`pty-exit-${ptyId}`, () => {
			if (cancelled) {
				return;
			}
			term.writeln("\r\n\x1b[2m[process exited]\x1b[0m");
		});

		const inputDisposable = term.onData((data) => {
			const bytes = Array.from(new TextEncoder().encode(data));
			invoke("pty_write", { id: ptyId, data: bytes }).catch(() => {});
		});

		const observer = new ResizeObserver(() => {
			fitAddon.fit();
			invoke("pty_resize", {
				id: ptyId,
				rows: term.rows,
				cols: term.cols,
			}).catch(() => {});
		});
		observer.observe(container);

		requestAnimationFrame(async () => {
			if (cancelled) {
				return;
			}
			fitAddon.fit();
			const { rows, cols } = term;

			const scrollback = await invoke<string | null>("pty_get_scrollback", {
				id: ptyId,
			});
			if (cancelled) {
				return;
			}
			const currentSkipPermissions = readBool(StorageKeys.skipPermissions, false);
			let needsSpawn = scrollback === null;
			if (scrollback !== null && !cmd) {
				const ptySkip = await invoke<boolean | null>("pty_skip_permissions", {
					id: ptyId,
				});
				if (cancelled) {
					return;
				}
				if (ptySkip !== null && ptySkip !== currentSkipPermissions) {
					term.clear();
					needsSpawn = true;
				}
			}
			if (!needsSpawn && scrollback !== null) {
				if (scrollback.length > 0) {
					term.write(b64ToBytes(scrollback));
				}
				invoke("pty_resize", { id: ptyId, rows, cols }).catch(() => {});
			} else {
				invoke("pty_spawn", {
					id: ptyId,
					cwd,
					rows,
					cols,
					resume: !cmd,
					cmd: cmd ?? null,
					skipPermissions: currentSkipPermissions,
					configDir: configDir ?? null,
				}).catch((err: unknown) => {
					if (cancelled) {
						return;
					}
					term.writeln(`\r\n\x1b[31mFailed to start terminal: ${err}\x1b[0m`);
				});
			}
		});

		return () => {
			cancelled = true;
			termRef.current = null;
			unlistenDataPromise.then((fn) => fn()).catch(() => {});
			unlistenExitPromise.then((fn) => fn()).catch(() => {});
			inputDisposable.dispose();
			observer.disconnect();
			term.dispose();
			// `cmd`-bearing panes are scratch shells (e.g., the split-view terminal).
			// They should die when toggled off; claude PTYs (no cmd) persist so the
			// session can be resumed later.
			if (cmd) {
				invoke("pty_kill", { id: ptyId }).catch(() => {});
			}
		};
	}, [ptyId, cwd, cmd]);

	return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
}
