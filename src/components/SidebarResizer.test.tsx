import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SidebarResizer } from "./SidebarResizer";

function dispatchMove(clientX: number): void {
	window.dispatchEvent(new MouseEvent("mousemove", { clientX, bubbles: true }));
}

function dispatchUp(): void {
	window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
}

beforeEach(() => {
	document.body.className = "";
	document.body.style.cursor = "";
	document.body.style.userSelect = "";
});

afterEach(() => {
	document.body.className = "";
	document.body.style.cursor = "";
	document.body.style.userSelect = "";
});

describe("SidebarResizer", () => {
	test("renders separator with ARIA attributes", () => {
		render(<SidebarResizer width={200} min={100} max={400} onChange={vi.fn()} />);
		const sep = screen.getByRole("separator");
		expect(sep.getAttribute("aria-orientation")).toBe("vertical");
		expect(sep.getAttribute("aria-valuenow")).toBe("200");
		expect(sep.getAttribute("aria-valuemin")).toBe("100");
		expect(sep.getAttribute("aria-valuemax")).toBe("400");
		expect(sep.getAttribute("aria-label")).toBe("Resize sidebar");
		expect(sep.getAttribute("tabIndex")).toBe("0");
	});

	test("mouse drag fires onChange with clamped delta", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={200} min={100} max={400} onChange={onChange} />);
		const sep = screen.getByRole("separator");
		fireEvent.mouseDown(sep, { clientX: 300 });
		dispatchMove(350);
		expect(onChange).toHaveBeenLastCalledWith(250);
		dispatchMove(310);
		expect(onChange).toHaveBeenLastCalledWith(210);
		dispatchUp();
	});

	test("drag below min clamps to min", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={150} min={120} max={400} onChange={onChange} />);
		fireEvent.mouseDown(screen.getByRole("separator"), { clientX: 300 });
		dispatchMove(0);
		expect(onChange).toHaveBeenLastCalledWith(120);
		dispatchUp();
	});

	test("drag above max clamps to max", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={350} min={100} max={400} onChange={onChange} />);
		fireEvent.mouseDown(screen.getByRole("separator"), { clientX: 300 });
		dispatchMove(1000);
		expect(onChange).toHaveBeenLastCalledWith(400);
		dispatchUp();
	});

	test("mouseup tears down listeners (no further onChange)", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={200} min={100} max={400} onChange={onChange} />);
		fireEvent.mouseDown(screen.getByRole("separator"), { clientX: 300 });
		dispatchMove(310);
		expect(onChange).toHaveBeenCalledTimes(1);
		dispatchUp();
		dispatchMove(400);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	test("ArrowRight increases width by step, clamped to max", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={395} min={100} max={400} onChange={onChange} />);
		fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
		expect(onChange).toHaveBeenCalledWith(400);
	});

	test("ArrowLeft decreases width by step, clamped to min", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={105} min={100} max={400} onChange={onChange} />);
		fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowLeft" });
		expect(onChange).toHaveBeenCalledWith(100);
	});

	test("ArrowRight away from max moves by exactly 8", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={200} min={100} max={400} onChange={onChange} />);
		fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
		expect(onChange).toHaveBeenCalledWith(208);
	});

	test("ArrowLeft away from min moves by exactly 8", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={200} min={100} max={400} onChange={onChange} />);
		fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowLeft" });
		expect(onChange).toHaveBeenCalledWith(192);
	});

	test("non-arrow key is ignored and does not preventDefault", () => {
		const onChange = vi.fn();
		render(<SidebarResizer width={200} min={100} max={400} onChange={onChange} />);
		const result = fireEvent.keyDown(screen.getByRole("separator"), { key: "Enter" });
		expect(onChange).not.toHaveBeenCalled();
		// fireEvent.keyDown returns false when preventDefault was called.
		expect(result).toBe(true);
	});

	test("mouseenter swaps background to border, mouseleave restores", () => {
		render(<SidebarResizer width={200} min={100} max={400} onChange={vi.fn()} />);
		const sep = screen.getByRole("separator");
		fireEvent.mouseEnter(sep);
		expect(sep.style.background).toBe("var(--border)");
		fireEvent.mouseLeave(sep);
		expect(sep.style.background).toBe("var(--bg-sidebar)");
	});
});
