import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { PositionedMenu } from "./PositionedMenu";

describe("PositionedMenu", () => {
	test("renders children and applies role=menu via prop", () => {
		const { getByRole } = render(
			<PositionedMenu x={10} y={20} role="menu">
				<div>contents</div>
			</PositionedMenu>,
		);
		const menu = getByRole("menu");
		expect(menu).toBeDefined();
		expect(menu.textContent).toBe("contents");
	});

	test("positions at (x, y) when within viewport", () => {
		const { getByRole } = render(
			<PositionedMenu x={50} y={60} role="menu">
				<div style={{ width: 100, height: 100 }}>x</div>
			</PositionedMenu>,
		);
		const menu = getByRole("menu") as HTMLDivElement;
		expect(menu.style.position).toBe("fixed");
		expect(menu.style.left).toBe("50px");
		expect(menu.style.top).toBe("60px");
	});

	test("shifts left when overflowing right edge", () => {
		// jsdom default window.innerWidth is 1024.
		const { getByRole } = render(
			<PositionedMenu x={2000} y={20} role="menu">
				<div style={{ width: 100, height: 50 }}>x</div>
			</PositionedMenu>,
		);
		const menu = getByRole("menu") as HTMLDivElement;
		// jsdom returns 0 for getBoundingClientRect width/height so this will
		// place at x; but assert it never overflows beyond innerWidth.
		const left = Number.parseInt(menu.style.left, 10);
		expect(left).toBeLessThanOrEqual(window.innerWidth);
	});

	test("forwards extra props (style, className)", () => {
		const { getByRole } = render(
			<PositionedMenu x={5} y={5} role="menu" className="my-menu" style={{ background: "red" }}>
				<div>c</div>
			</PositionedMenu>,
		);
		const menu = getByRole("menu") as HTMLDivElement;
		expect(menu.className).toBe("my-menu");
		expect(menu.style.background).toBe("red");
		expect(menu.style.position).toBe("fixed");
	});

	test("re-measures when x or y change", () => {
		const { getByRole, rerender } = render(
			<PositionedMenu x={10} y={10} role="menu">
				<div>c</div>
			</PositionedMenu>,
		);
		rerender(
			<PositionedMenu x={300} y={400} role="menu">
				<div>c</div>
			</PositionedMenu>,
		);
		const menu = getByRole("menu") as HTMLDivElement;
		expect(menu.style.left).toBe("300px");
		expect(menu.style.top).toBe("400px");
	});
});
