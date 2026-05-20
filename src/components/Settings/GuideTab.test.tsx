import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { GuideTab } from "./GuideTab";

vi.mock("@tauri-apps/plugin-opener", () => ({
	openUrl: vi.fn(() => Promise.resolve()),
}));

describe("GuideTab", () => {
	test("renders nav items", () => {
		render(<GuideTab />);
		expect(screen.getByRole("button", { name: "Search & Filter" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Activity" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Actions" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Filters" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Groups" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Multi-window" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Multi-profile" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Themes" })).toBeDefined();
	});

	test("defaults to filtering guide", () => {
		render(<GuideTab />);
		expect(screen.getByText(/sidebar header has clickable controls/)).toBeDefined();
	});

	test("clicking Activity nav switches to activity guide", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Activity" }));
		expect(screen.getByText(/coloured status dot/)).toBeDefined();
	});

	test("clicking Actions nav switches to actions guide", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Actions" }));
		expect(screen.getByText(/Right-click a session/)).toBeDefined();
	});

	test("clicking Filters nav switches to ignore guide", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Filters" }));
		expect(screen.getByText(/Hide sessions from the sidebar/)).toBeDefined();
	});

	test("clicking Groups nav switches to groups guide", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Groups" }));
		expect(screen.getByText(/Drag sessions onto a group header/)).toBeDefined();
	});

	test("clicking Multi-window nav switches to multiwindow guide", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Multi-window" }));
		expect(screen.getByText(/opens a new window/)).toBeDefined();
	});

	test("clicking Multi-profile nav switches to multiprofile guide", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Multi-profile" }));
		expect(screen.getByText(/multiple Claude accounts/)).toBeDefined();
	});

	test("clicking Themes nav switches to themes guide and exposes README button", () => {
		render(<GuideTab />);
		fireEvent.click(screen.getByRole("button", { name: "Themes" }));
		const readme = screen.getByRole("button", { name: "README" });
		expect(readme).toBeDefined();
		fireEvent.click(readme);
	});
});
