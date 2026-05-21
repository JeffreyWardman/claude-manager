import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SectionHeaderButton } from "./SectionHeaderButton";

describe("SectionHeaderButton", () => {
	test("renders label, aria-expanded reflects !collapsed", () => {
		render(
			<SectionHeaderButton
				label="GROUPS"
				collapsed={false}
				onToggle={() => {}}
				ariaLabel="Toggle groups"
			/>,
		);
		const btn = screen.getByRole("button", { name: "Toggle groups" });
		expect(btn.getAttribute("aria-expanded")).toBe("true");
		expect(btn.textContent).toContain("GROUPS");
	});

	test("collapsed=true sets aria-expanded=false", () => {
		render(
			<SectionHeaderButton label="X" collapsed={true} onToggle={() => {}} ariaLabel="Toggle x" />,
		);
		expect(screen.getByRole("button", { name: "Toggle x" }).getAttribute("aria-expanded")).toBe(
			"false",
		);
	});

	test("onToggle fires when clicked", () => {
		const onToggle = vi.fn();
		render(<SectionHeaderButton label="L" collapsed={false} onToggle={onToggle} ariaLabel="al" />);
		fireEvent.click(screen.getByRole("button", { name: "al" }));
		expect(onToggle).toHaveBeenCalledTimes(1);
	});

	test("count is rendered when defined (including 0)", () => {
		const { rerender } = render(
			<SectionHeaderButton
				label="L"
				collapsed={false}
				onToggle={() => {}}
				ariaLabel="al"
				count={7}
			/>,
		);
		expect(screen.getByText("7")).toBeDefined();
		rerender(
			<SectionHeaderButton
				label="L"
				collapsed={false}
				onToggle={() => {}}
				ariaLabel="al"
				count={0}
			/>,
		);
		expect(screen.getByText("0")).toBeDefined();
	});

	test("count is omitted when undefined", () => {
		render(<SectionHeaderButton label="L" collapsed={false} onToggle={() => {}} ariaLabel="al" />);
		const btn = screen.getByRole("button", { name: "al" });
		expect(btn.querySelectorAll("span").length).toBe(2); // chevron + label only
	});

	test("className passthrough", () => {
		render(
			<SectionHeaderButton
				label="L"
				collapsed={false}
				onToggle={() => {}}
				ariaLabel="al"
				className="my-class"
			/>,
		);
		expect(screen.getByRole("button", { name: "al" }).className).toBe("my-class");
	});

	test("style prop merges onto button", () => {
		render(
			<SectionHeaderButton
				label="L"
				collapsed={false}
				onToggle={() => {}}
				ariaLabel="al"
				style={{ padding: 6 }}
			/>,
		);
		expect((screen.getByRole("button", { name: "al" }) as HTMLButtonElement).style.padding).toBe(
			"6px",
		);
	});

	test("hover handlers fire without throwing", () => {
		render(<SectionHeaderButton label="L" collapsed={false} onToggle={() => {}} ariaLabel="al" />);
		const btn = screen.getByRole("button", { name: "al" });
		fireEvent.mouseEnter(btn);
		expect((btn as HTMLButtonElement).style.color).toBe("var(--text-secondary)");
		fireEvent.mouseLeave(btn);
		expect((btn as HTMLButtonElement).style.color).toBe("var(--text-muted)");
	});

	test("button sets minHeight: 24 for WCAG 2.5.8 hit-target compliance", () => {
		render(<SectionHeaderButton label="L" collapsed={false} onToggle={() => {}} ariaLabel="al" />);
		const btn = screen.getByRole("button", { name: "al" }) as HTMLButtonElement;
		expect(btn.style.minHeight).toBe("24px");
	});
});
