import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Theme } from "../../themes";
import { ThemeTab } from "./ThemeTab";

const makeTheme = (id: string, name: string, lightBg = false): Theme => ({
	id,
	name,
	bg: { sidebar: lightBg ? "#ffffff" : "#000000", main: lightBg ? "#ffffff" : "#000000" },
	border: "#888888",
	text: {
		primary: "#111111",
		secondary: "#222222",
		muted: "#333333",
		veryMuted: "#444444",
	},
	item: { selected: "#555555", hover: "#666666" },
	accent: "#ff0000",
	terminal: {
		red: "#f00",
		green: "#0f0",
		yellow: "#ff0",
		blue: "#00f",
		magenta: "#f0f",
		cyan: "#0ff",
	},
});

const darkA = makeTheme("alpha-dark", "Alpha Dark", false);
const lightA = makeTheme("alpha-light", "Alpha Light", true);
const darkB = makeTheme("beta-dark", "Beta Dark", false);

describe("ThemeTab", () => {
	test("renders search input and theme list", () => {
		const setThemeId = vi.fn();
		const previewTheme = vi.fn();
		const clearPreview = vi.fn();
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA, darkB]}
				setThemeId={setThemeId}
				previewTheme={previewTheme}
				clearPreview={clearPreview}
			/>,
		);
		expect(screen.getByLabelText("Search themes")).toBeDefined();
		expect(screen.getByRole("group", { name: "Themes" })).toBeDefined();
		expect(screen.getByText("Alpha Dark")).toBeDefined();
	});

	test("typing in search filters themes", () => {
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA, darkB]}
				setThemeId={vi.fn()}
				previewTheme={vi.fn()}
				clearPreview={vi.fn()}
			/>,
		);
		const input = screen.getByLabelText("Search themes");
		fireEvent.change(input, { target: { value: "beta" } });
		expect(screen.queryByText("Alpha Dark")).toBeNull();
		expect(screen.getByText("Beta Dark")).toBeDefined();
	});

	test("clicking a card calls setThemeId with its id", () => {
		const setThemeId = vi.fn();
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA]}
				setThemeId={setThemeId}
				previewTheme={vi.fn()}
				clearPreview={vi.fn()}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: /Alpha Dark/ }));
		expect(setThemeId).toHaveBeenCalledWith("alpha-dark");
	});

	test("hovering a card calls previewTheme", () => {
		const previewTheme = vi.fn();
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA]}
				setThemeId={vi.fn()}
				previewTheme={previewTheme}
				clearPreview={vi.fn()}
			/>,
		);
		fireEvent.mouseEnter(screen.getByRole("button", { name: /Alpha Light/ }));
		expect(previewTheme).toHaveBeenCalled();
		expect(previewTheme.mock.calls[0][0].id).toBe("alpha-light");
	});

	test("mouse leaving list triggers clearPreview", () => {
		const clearPreview = vi.fn();
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA]}
				setThemeId={vi.fn()}
				previewTheme={vi.fn()}
				clearPreview={clearPreview}
			/>,
		);
		fireEvent.mouseLeave(screen.getByRole("group", { name: "Themes" }));
		expect(clearPreview).toHaveBeenCalled();
	});

	test("active theme shows checkmark", () => {
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA]}
				setThemeId={vi.fn()}
				previewTheme={vi.fn()}
				clearPreview={vi.fn()}
			/>,
		);
		expect(screen.getByText("✓")).toBeDefined();
	});

	test("theme cards expose aria-pressed reflecting selected state", () => {
		render(
			<ThemeTab
				theme={darkA}
				allThemes={[darkA, lightA]}
				setThemeId={vi.fn()}
				previewTheme={vi.fn()}
				clearPreview={vi.fn()}
			/>,
		);
		const active = screen.getByRole("button", { name: /Theme: Alpha Dark \(selected\)/ });
		expect(active.getAttribute("aria-pressed")).toBe("true");
		const inactive = screen.getByRole("button", { name: /^Theme: Alpha Light$/ });
		expect(inactive.getAttribute("aria-pressed")).toBe("false");
	});
});
