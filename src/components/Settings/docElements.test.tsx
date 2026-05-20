import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Code, Kbd, P, Table } from "./docElements";

describe("docElements", () => {
	test("P renders as a <p> with children", () => {
		const { container } = render(<P>hello</P>);
		const p = container.querySelector("p");
		expect(p).not.toBeNull();
		expect(p?.textContent).toBe("hello");
	});

	test("Kbd renders as a <kbd> with children", () => {
		const { container } = render(<Kbd>⌘</Kbd>);
		const kbd = container.querySelector("kbd");
		expect(kbd).not.toBeNull();
		expect(kbd?.textContent).toBe("⌘");
	});

	test("Code renders as a <code> with children", () => {
		const { container } = render(<Code>npm</Code>);
		const code = container.querySelector("code");
		expect(code).not.toBeNull();
		expect(code?.textContent).toBe("npm");
	});

	test("Table renders one row per entry with left and right cells", () => {
		const rows: [string, string][] = [
			["First", "one"],
			["Second", "two"],
		];
		const { container, getByText } = render(<Table rows={rows} />);
		expect(getByText("First")).toBeDefined();
		expect(getByText("one")).toBeDefined();
		expect(getByText("Second")).toBeDefined();
		expect(getByText("two")).toBeDefined();
		const rowDivs = container.firstElementChild?.children;
		expect(rowDivs?.length).toBe(2);
	});
});
