import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { HotkeysTab } from "./HotkeysTab";

describe("HotkeysTab", () => {
	test("renders descriptions and key chips for each hotkey", () => {
		render(<HotkeysTab />);
		expect(screen.getByText("Command palette")).toBeDefined();
		expect(screen.getByText("Find in conversations")).toBeDefined();
		expect(screen.getByText("Settings")).toBeDefined();
		expect(screen.getByText("New window")).toBeDefined();
		expect(screen.getByText("Toggle sidebar")).toBeDefined();
	});

	test("renders multiple kbd elements", () => {
		const { container } = render(<HotkeysTab />);
		const kbds = container.querySelectorAll("kbd");
		expect(kbds.length).toBeGreaterThanOrEqual(10);
	});

	test("renders specific key combos as visible text", () => {
		render(<HotkeysTab />);
		expect(screen.getByText("⌘K")).toBeDefined();
		expect(screen.getByText("⌘B")).toBeDefined();
		expect(screen.getByText("⌘1–9")).toBeDefined();
	});
});
