import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import type { PaneLayout } from "../types";
import { LayoutIcon } from "./LayoutIcon";

describe("LayoutIcon", () => {
	test("renders 1x1 with one cell", () => {
		const { container } = render(<LayoutIcon layout="1x1" />);
		const root = container.firstChild as HTMLDivElement;
		expect(root).not.toBeNull();
		expect(root.style.display).toBe("grid");
		expect(root.style.gridTemplateColumns).toBe("repeat(1, 1fr)");
		expect(root.style.gridTemplateRows).toBe("repeat(1, 1fr)");
		expect(root.children.length).toBe(1);
	});

	test("renders 2x2 with four cells", () => {
		const { container } = render(<LayoutIcon layout="2x2" />);
		const root = container.firstChild as HTMLDivElement;
		expect(root.children.length).toBe(4);
		expect(root.style.gridTemplateColumns).toBe("repeat(2, 1fr)");
		expect(root.style.gridTemplateRows).toBe("repeat(2, 1fr)");
	});

	test("renders 1+3 (asymmetric) with four cells and merged top row", () => {
		const { container } = render(<LayoutIcon layout="1+3" />);
		const root = container.firstChild as HTMLDivElement;
		expect(root.children.length).toBe(4);
		const first = root.children[0] as HTMLDivElement;
		expect(first.style.gridColumn).toBe("1 / 4");
		expect(first.style.gridRow).toBe("1");
	});

	test("renders 3x2 with six cells", () => {
		const { container } = render(<LayoutIcon layout="3x2" />);
		const root = container.firstChild as HTMLDivElement;
		expect(root.children.length).toBe(6);
	});

	test("returns null for unknown layout (defensive branch)", () => {
		const { container } = render(<LayoutIcon layout={"bogus" as PaneLayout} />);
		expect(container.firstChild).toBeNull();
	});
});
