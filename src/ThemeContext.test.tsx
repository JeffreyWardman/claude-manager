import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { StorageKeys } from "./storage";
import { applyTheme, ThemeProvider, useTheme } from "./ThemeContext";
import { defaultTheme, themes } from "./themes";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

const showMock = vi.fn();
vi.mock("@tauri-apps/api/window", () => ({
	getCurrentWindow: () => ({ show: showMock }),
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

beforeEach(() => {
	memStore.clear();
	invokeMock.mockReset();
	invokeMock.mockResolvedValue([]);
	showMock.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
	memStore.clear();
});

function Consumer() {
	const ctx = useTheme();
	return (
		<div>
			<span data-testid="theme-id">{ctx.theme.id}</span>
			<span data-testid="theme-count">{ctx.allThemes.length}</span>
			<button type="button" onClick={() => ctx.setThemeId("dark")}>
				set-dark
			</button>
			<button type="button" onClick={() => ctx.previewTheme(themes[1])}>
				preview
			</button>
			<button type="button" onClick={() => ctx.clearPreview()}>
				clear
			</button>
		</div>
	);
}

describe("applyTheme", () => {
	test("writes CSS vars onto :root", () => {
		applyTheme(defaultTheme);
		const root = document.documentElement;
		expect(root.style.getPropertyValue("--bg-main")).toBe(defaultTheme.bg.main);
		expect(root.style.getPropertyValue("--accent")).toBe(defaultTheme.accent);
		expect(root.style.getPropertyValue("--text-primary")).toBe(defaultTheme.text.primary);
	});

	test("caches bg colors in localStorage for next-window paint", () => {
		applyTheme(defaultTheme);
		expect(memStore.get(StorageKeys.themeBgMain)).toBe(defaultTheme.bg.main);
		expect(memStore.get(StorageKeys.themeBgSidebar)).toBe(defaultTheme.bg.sidebar);
	});

	test("ignores localStorage failures (try/catch)", () => {
		const setItemSpy = vi.spyOn(globalThis.localStorage, "setItem").mockImplementation(() => {
			throw new Error("quota");
		});
		expect(() => applyTheme(defaultTheme)).not.toThrow();
		setItemSpy.mockRestore();
	});
});

describe("ThemeProvider", () => {
	test("default theme applied when localStorage empty", async () => {
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		expect(screen.getByTestId("theme-id").textContent).toBe(defaultTheme.id);
		await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("get_custom_themes"));
	});

	test("reads stored themeId on mount", () => {
		memStore.set(StorageKeys.theme, themes[1].id);
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		expect(screen.getByTestId("theme-id").textContent).toBe(themes[1].id);
	});

	test("falls back to defaultTheme when stored id is unknown", () => {
		memStore.set(StorageKeys.theme, "totally-fake-id-xxx");
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		expect(screen.getByTestId("theme-id").textContent).toBe(defaultTheme.id);
	});

	test("merges valid custom themes from backend", async () => {
		const customTheme = {
			id: "mine",
			name: "Mine",
			accent: "#fff",
			border: "#000",
			bg: { main: "#111", sidebar: "#222" },
			text: { primary: "#fff", secondary: "#aaa", muted: "#888", veryMuted: "#666" },
			item: { selected: "#333", hover: "#444" },
			terminal: { background: "#111", foreground: "#fff" },
		};
		invokeMock.mockResolvedValueOnce([customTheme]);
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await waitFor(() =>
			expect(Number(screen.getByTestId("theme-count").textContent)).toBe(themes.length + 1),
		);
	});

	test("filters invalid custom themes", async () => {
		invokeMock.mockResolvedValueOnce([
			null,
			"bad",
			{ id: 1 },
			{ id: "x", name: "n" }, // missing required fields
		]);
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await waitFor(() => expect(invokeMock).toHaveBeenCalled());
		expect(Number(screen.getByTestId("theme-count").textContent)).toBe(themes.length);
	});

	test("filters custom themes that shadow builtin ids", async () => {
		const shadow = {
			...themes[0],
			name: "Shadow",
		};
		invokeMock.mockResolvedValueOnce([shadow]);
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await waitFor(() => expect(invokeMock).toHaveBeenCalled());
		expect(Number(screen.getByTestId("theme-count").textContent)).toBe(themes.length);
	});

	test("swallows invoke rejection without crashing", async () => {
		invokeMock.mockRejectedValueOnce(new Error("rpc fail"));
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await waitFor(() => expect(invokeMock).toHaveBeenCalled());
		expect(screen.getByTestId("theme-id").textContent).toBe(defaultTheme.id);
	});

	test("setThemeId persists to localStorage and updates state", async () => {
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await act(async () => {
			screen.getByText("set-dark").click();
		});
		expect(memStore.get(StorageKeys.theme)).toBe("dark");
	});

	test("previewTheme applies the previewed theme to :root", async () => {
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await act(async () => {
			screen.getByText("preview").click();
		});
		expect(document.documentElement.style.getPropertyValue("--bg-main")).toBe(themes[1].bg.main);
	});

	test("clearPreview restores the current theme", async () => {
		memStore.set(StorageKeys.theme, themes[2].id);
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await act(async () => {
			screen.getByText("preview").click();
		});
		await act(async () => {
			screen.getByText("clear").click();
		});
		expect(document.documentElement.style.getPropertyValue("--bg-main")).toBe(themes[2].bg.main);
	});

	test("calls getCurrentWindow().show() after theme is applied", async () => {
		render(
			<ThemeProvider>
				<Consumer />
			</ThemeProvider>,
		);
		await waitFor(() => expect(showMock).toHaveBeenCalled());
	});
});

describe("useTheme default context", () => {
	test("returns default-context no-op functions when no ThemeProvider is mounted", () => {
		// Consumer without a provider hits the default context — exercises the
		// no-op setThemeId/previewTheme/clearPreview placeholders.
		render(<Consumer />);
		// All three default no-ops should fire without crashing.
		expect(() => screen.getByText("set-dark").click()).not.toThrow();
		expect(() => screen.getByText("preview").click()).not.toThrow();
		expect(() => screen.getByText("clear").click()).not.toThrow();
	});
});
