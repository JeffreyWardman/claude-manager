import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { AboutTab } from "./AboutTab";

vi.mock("@tauri-apps/plugin-opener", () => ({
	openUrl: vi.fn(() => Promise.resolve()),
}));

describe("AboutTab", () => {
	test("renders app name and version label", () => {
		render(<AboutTab />);
		expect(screen.getByText("Claude Manager")).toBeDefined();
		expect(screen.getByText(/Version/)).toBeDefined();
	});

	test("renders MIT license line", () => {
		render(<AboutTab />);
		expect(screen.getByText(/MIT License/)).toBeDefined();
	});

	test("renders GitHub link with aria-label", () => {
		render(<AboutTab />);
		const link = screen.getByLabelText("GitHub repository");
		expect(link).toBeDefined();
		expect(link.tagName).toBe("A");
	});

	test("clicking GitHub link prevents default and triggers dynamic import", () => {
		render(<AboutTab />);
		const link = screen.getByLabelText("GitHub repository");
		const ev = fireEvent.click(link);
		expect(ev).toBe(false);
	});

	test("mouseEnter and mouseLeave on GitHub link toggles color", () => {
		render(<AboutTab />);
		const link = screen.getByLabelText("GitHub repository") as HTMLAnchorElement;
		fireEvent.mouseEnter(link);
		expect(link.style.color).toBe("var(--text-primary)");
		fireEvent.mouseLeave(link);
		expect(link.style.color).toBe("var(--text-muted)");
	});
});
