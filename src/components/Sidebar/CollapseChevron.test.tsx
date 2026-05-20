import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { CollapseChevron } from "./CollapseChevron";

describe("CollapseChevron", () => {
	test("collapsed=true rotates -90deg", () => {
		const { container } = render(<CollapseChevron collapsed={true} />);
		const span = container.querySelector("span");
		expect(span).not.toBeNull();
		expect(span?.getAttribute("aria-hidden")).toBe("true");
		expect((span as HTMLSpanElement).style.transform).toBe("rotate(-90deg)");
		expect(span?.textContent).toBe("▾");
	});

	test("collapsed=false rotates 0deg", () => {
		const { container } = render(<CollapseChevron collapsed={false} />);
		const span = container.querySelector("span");
		expect((span as HTMLSpanElement).style.transform).toBe("rotate(0deg)");
	});

	test("style prop merges into inline style", () => {
		const { container } = render(<CollapseChevron collapsed={false} style={{ marginRight: 4 }} />);
		const span = container.querySelector("span");
		expect((span as HTMLSpanElement).style.marginRight).toBe("4px");
		expect((span as HTMLSpanElement).style.transform).toBe("rotate(0deg)");
	});
});
