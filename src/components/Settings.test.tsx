import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { PaneLayout, Profile } from "../types";
import { Settings } from "./Settings";

vi.mock("../ThemeContext", () => ({
	useTheme: () => ({
		theme: { id: "x", terminal: {} },
		allThemes: [],
		setThemeId: vi.fn(),
		previewTheme: vi.fn(),
		clearPreview: vi.fn(),
	}),
}));

vi.mock("./Settings/PreferencesTab", () => ({
	PreferencesTab: () => <div data-testid="tab-preferences" />,
}));
vi.mock("./Settings/ThemeTab", () => ({
	ThemeTab: () => <div data-testid="tab-theme" />,
}));
vi.mock("./Settings/HotkeysTab", () => ({
	HotkeysTab: () => <div data-testid="tab-hotkeys" />,
}));
vi.mock("./Settings/GuideTab", () => ({
	GuideTab: () => <div data-testid="tab-guide" />,
}));
vi.mock("./Settings/AboutTab", () => ({
	AboutTab: () => <div data-testid="tab-about" />,
}));

function defaultProps() {
	return {
		onClose: vi.fn(),
		enabledLayouts: ["1x1"] as PaneLayout[],
		onChangeEnabledLayouts: vi.fn(),
		profiles: [] as Profile[],
		onSaveProfiles: vi.fn(),
		onRefreshProfiles: vi.fn(),
		hideStaleEnabled: false,
		hideStaleMin: 5,
		onChangeHideStale: vi.fn(),
		hideOldEnabled: false,
		hideOldDays: 30,
		onChangeHideOld: vi.fn(),
		maxSessions: 100,
		onChangeMaxSessions: vi.fn(),
		aliveSessionCount: 0,
		onReloadActiveSessions: vi.fn(),
	};
}

describe("Settings", () => {
	test("renders modal with aria-modal and label", () => {
		render(<Settings {...defaultProps()} />);
		const dialog = screen.getByRole("dialog", { name: "Settings" });
		expect(dialog.getAttribute("aria-modal")).toBe("true");
	});

	test("renders all 5 tabs", () => {
		render(<Settings {...defaultProps()} />);
		expect(screen.getByRole("tab", { name: "Preferences" })).toBeTruthy();
		expect(screen.getByRole("tab", { name: "Theme" })).toBeTruthy();
		expect(screen.getByRole("tab", { name: "Hotkeys" })).toBeTruthy();
		expect(screen.getByRole("tab", { name: "Guide" })).toBeTruthy();
		expect(screen.getByRole("tab", { name: "About" })).toBeTruthy();
	});

	test("Preferences tab is shown by default", () => {
		render(<Settings {...defaultProps()} />);
		expect(screen.getByTestId("tab-preferences")).toBeTruthy();
	});

	test("clicking Theme tab swaps content", () => {
		render(<Settings {...defaultProps()} />);
		fireEvent.click(screen.getByRole("tab", { name: "Theme" }));
		expect(screen.getByTestId("tab-theme")).toBeTruthy();
	});

	test("clicking Hotkeys tab swaps content", () => {
		render(<Settings {...defaultProps()} />);
		fireEvent.click(screen.getByRole("tab", { name: "Hotkeys" }));
		expect(screen.getByTestId("tab-hotkeys")).toBeTruthy();
	});

	test("clicking Guide tab swaps content", () => {
		render(<Settings {...defaultProps()} />);
		fireEvent.click(screen.getByRole("tab", { name: "Guide" }));
		expect(screen.getByTestId("tab-guide")).toBeTruthy();
	});

	test("clicking About tab swaps content", () => {
		render(<Settings {...defaultProps()} />);
		fireEvent.click(screen.getByRole("tab", { name: "About" }));
		expect(screen.getByTestId("tab-about")).toBeTruthy();
	});

	test("backdrop click closes the modal", () => {
		const onClose = vi.fn();
		render(<Settings {...defaultProps()} onClose={onClose} />);
		// Backdrop is the outer dialog role element; click outside the content.
		fireEvent.click(screen.getByRole("dialog"));
		expect(onClose).toHaveBeenCalled();
	});

	test("clicking inside the panel does NOT close (stopPropagation)", () => {
		const onClose = vi.fn();
		render(<Settings {...defaultProps()} onClose={onClose} />);
		fireEvent.click(screen.getByTestId("tab-preferences"));
		expect(onClose).not.toHaveBeenCalled();
	});

	test("close button (×) calls onClose", () => {
		const onClose = vi.fn();
		render(<Settings {...defaultProps()} onClose={onClose} />);
		fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
		expect(onClose).toHaveBeenCalled();
	});

	test("close button hover/leave swaps color", () => {
		render(<Settings {...defaultProps()} />);
		const btn = screen.getByRole("button", { name: "Close settings" });
		fireEvent.mouseEnter(btn);
		expect(btn.style.color).toBe("var(--text-primary)");
		fireEvent.mouseLeave(btn);
		expect(btn.style.color).toBe("var(--text-muted)");
	});

	test("Escape via focus trap closes the modal", () => {
		const onClose = vi.fn();
		render(<Settings {...defaultProps()} onClose={onClose} />);
		fireEvent.keyDown(document.body, { key: "Escape" });
		expect(onClose).toHaveBeenCalled();
	});
});
