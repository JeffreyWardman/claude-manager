import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { MenuItem } from "./MenuItem";

describe("MenuItem", () => {
	test("renders children with role=menuitem and default text color", () => {
		render(<MenuItem onClick={() => {}}>Item</MenuItem>);
		const btn = screen.getByRole("menuitem", { name: "Item" });
		expect((btn as HTMLButtonElement).style.color).toBe("var(--text-secondary)");
	});

	test("variant=danger overrides color", () => {
		render(
			<MenuItem onClick={() => {}} variant="danger">
				Delete
			</MenuItem>,
		);
		const btn = screen.getByRole("menuitem", { name: "Delete" });
		expect((btn as HTMLButtonElement).style.color).toBe("var(--danger)");
	});

	test("variant=default explicit behaves like default", () => {
		render(
			<MenuItem onClick={() => {}} variant="default">
				Plain
			</MenuItem>,
		);
		const btn = screen.getByRole("menuitem", { name: "Plain" });
		expect((btn as HTMLButtonElement).style.color).toBe("var(--text-secondary)");
	});

	test("onClick fires", () => {
		const onClick = vi.fn();
		render(<MenuItem onClick={onClick}>Go</MenuItem>);
		fireEvent.click(screen.getByRole("menuitem", { name: "Go" }));
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	test("hover/unhover swaps background without crashing", () => {
		render(<MenuItem onClick={() => {}}>Hov</MenuItem>);
		const btn = screen.getByRole("menuitem", { name: "Hov" });
		fireEvent.mouseEnter(btn);
		expect((btn as HTMLButtonElement).style.background).toBe("var(--item-hover)");
		fireEvent.mouseLeave(btn);
		expect((btn as HTMLButtonElement).style.background).toBe("none");
	});

	test("style prop overrides base", () => {
		render(
			<MenuItem onClick={() => {}} style={{ fontSize: 22 }}>
				Sized
			</MenuItem>,
		);
		const btn = screen.getByRole("menuitem", { name: "Sized" });
		expect((btn as HTMLButtonElement).style.fontSize).toBe("22px");
	});

	test("style prop can override danger color when combined", () => {
		render(
			<MenuItem onClick={() => {}} variant="danger" style={{ color: "red" }}>
				X
			</MenuItem>,
		);
		const btn = screen.getByRole("menuitem", { name: "X" });
		expect((btn as HTMLButtonElement).style.color).toBe("red");
	});

	test("ariaCurrent=true sets aria-current='true' on the menuitem", () => {
		render(
			<MenuItem onClick={() => {}} ariaCurrent>
				Active
			</MenuItem>,
		);
		expect(screen.getByRole("menuitem").getAttribute("aria-current")).toBe("true");
	});

	test("ariaCurrent=false / omitted leaves aria-current absent", () => {
		render(<MenuItem onClick={() => {}}>Inactive</MenuItem>);
		expect(screen.getByRole("menuitem").getAttribute("aria-current")).toBeNull();
	});
});
