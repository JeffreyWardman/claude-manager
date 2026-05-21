import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { LAYOUT_ORDER } from "../../../groupOps";
import { LayoutsSection } from "./LayoutsSection";

describe("LayoutsSection", () => {
	test("renders every layout option as a button", () => {
		render(<LayoutsSection enabledLayouts={["1x1", "2x1"]} onChangeEnabledLayouts={() => {}} />);
		for (const layout of LAYOUT_ORDER) {
			// Escape regex metacharacters in the layout label (e.g. "2+1").
			const safe = layout.replace(/[+]/g, "\\+");
			expect(screen.getByRole("button", { name: new RegExp(safe) })).toBeDefined();
		}
		expect(screen.getByText("TILING LAYOUTS")).toBeDefined();
	});

	test("enabled layout has accent border + full opacity", () => {
		render(<LayoutsSection enabledLayouts={["2x1"]} onChangeEnabledLayouts={() => {}} />);
		const btn = screen.getByRole("button", { name: /2x1/ }) as HTMLButtonElement;
		expect(btn.style.opacity).toBe("1");
		expect(btn.style.borderColor || btn.style.border).toMatch(/var\(--accent\)/);
	});

	test("disabled layout has reduced opacity", () => {
		render(<LayoutsSection enabledLayouts={["1x1"]} onChangeEnabledLayouts={() => {}} />);
		const btn = screen.getByRole("button", { name: /2x2/ }) as HTMLButtonElement;
		expect(btn.style.opacity).toBe("0.4");
	});

	test("clicking enabled layout toggles it off", () => {
		const onChange = vi.fn();
		render(<LayoutsSection enabledLayouts={["1x1", "2x1"]} onChangeEnabledLayouts={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /2x1/ }));
		expect(onChange).toHaveBeenCalledWith(["1x1"]);
	});

	test("clicking disabled layout toggles it on", () => {
		const onChange = vi.fn();
		render(<LayoutsSection enabledLayouts={["1x1"]} onChangeEnabledLayouts={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /2x2/ }));
		expect(onChange).toHaveBeenCalledWith(["1x1", "2x2"]);
	});

	test("1x1 button click is a no-op (always-on)", () => {
		const onChange = vi.fn();
		render(<LayoutsSection enabledLayouts={["1x1"]} onChangeEnabledLayouts={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /1x1/ }));
		expect(onChange).not.toHaveBeenCalled();
	});

	test("each tile exposes aria-pressed matching enabled state", () => {
		render(<LayoutsSection enabledLayouts={["1x1", "2x1"]} onChangeEnabledLayouts={() => {}} />);
		const enabledTile = screen.getByRole("button", { name: /Layout 2x1/ });
		expect(enabledTile.getAttribute("aria-pressed")).toBe("true");
		const disabledTile = screen.getByRole("button", { name: /Layout 2x2/ });
		expect(disabledTile.getAttribute("aria-pressed")).toBe("false");
	});

	test("1x1 tile is announced as aria-disabled (always-on)", () => {
		render(<LayoutsSection enabledLayouts={["1x1"]} onChangeEnabledLayouts={() => {}} />);
		const lockedTile = screen.getByRole("button", { name: /Layout 1x1 \(always enabled\)/ });
		expect(lockedTile.getAttribute("aria-disabled")).toBe("true");
	});
});
