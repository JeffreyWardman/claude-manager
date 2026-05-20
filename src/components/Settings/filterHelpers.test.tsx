import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { FilterRow, InfoBadge, NumberField } from "./filterHelpers";

describe("FilterRow", () => {
	test("renders label and child content", () => {
		render(
			<FilterRow label="Width" tooltip="Help">
				<span data-testid="child">child</span>
			</FilterRow>,
		);
		expect(screen.getByText("Width")).toBeDefined();
		expect(screen.getByTestId("child")).toBeDefined();
	});

	test("renders the InfoBadge for the row", () => {
		render(
			<FilterRow label="Width" tooltip="Help">
				<span>child</span>
			</FilterRow>,
		);
		expect(screen.getByLabelText("Width info")).toBeDefined();
	});
});

describe("InfoBadge", () => {
	test("renders the trigger with aria-label", () => {
		render(<InfoBadge label="Days" tooltip="How many days" />);
		expect(screen.getByLabelText("Days info")).toBeDefined();
	});

	test("does not render tooltip until hovered", () => {
		render(<InfoBadge label="Days" tooltip="How many days" />);
		expect(screen.queryByRole("tooltip")).toBeNull();
	});

	test("mouseEnter shows tooltip with tooltip text, mouseLeave hides it", () => {
		render(<InfoBadge label="Days" tooltip="How many days" />);
		const trigger = screen.getByLabelText("Days info");
		fireEvent.mouseEnter(trigger);
		const tip = screen.getByRole("tooltip");
		expect(tip.textContent).toBe("How many days");
		fireEvent.mouseLeave(trigger);
		expect(screen.queryByRole("tooltip")).toBeNull();
	});

	test("focus shows tooltip, blur hides it", () => {
		render(<InfoBadge label="Days" tooltip="t" />);
		const trigger = screen.getByLabelText("Days info");
		fireEvent.focus(trigger);
		expect(screen.getByRole("tooltip")).toBeDefined();
		fireEvent.blur(trigger);
		expect(screen.queryByRole("tooltip")).toBeNull();
	});
});

describe("NumberField", () => {
	test("renders with value and aria-label", () => {
		render(
			<NumberField
				value="5"
				onChange={vi.fn()}
				onCommit={vi.fn()}
				onRevert={vi.fn()}
				ariaLabel="Count"
			/>,
		);
		const input = screen.getByLabelText("Count") as HTMLInputElement;
		expect(input.value).toBe("5");
	});

	test("typing digits calls onChange with sanitized value", () => {
		const onChange = vi.fn();
		render(
			<NumberField
				value=""
				onChange={onChange}
				onCommit={vi.fn()}
				onRevert={vi.fn()}
				ariaLabel="Count"
			/>,
		);
		fireEvent.change(screen.getByLabelText("Count"), { target: { value: "12abc" } });
		expect(onChange).toHaveBeenCalledWith("12");
	});

	test("non-digit-only input strips non-digits", () => {
		const onChange = vi.fn();
		render(
			<NumberField
				value=""
				onChange={onChange}
				onCommit={vi.fn()}
				onRevert={vi.fn()}
				ariaLabel="Count"
			/>,
		);
		fireEvent.change(screen.getByLabelText("Count"), { target: { value: "abc" } });
		expect(onChange).toHaveBeenCalledWith("");
	});

	test("blur with valid number calls onCommit with floored value", () => {
		const onCommit = vi.fn();
		const onRevert = vi.fn();
		render(
			<NumberField
				value="7"
				onChange={vi.fn()}
				onCommit={onCommit}
				onRevert={onRevert}
				ariaLabel="Count"
			/>,
		);
		const input = screen.getByLabelText("Count");
		fireEvent.focus(input);
		fireEvent.blur(input);
		expect(onCommit).toHaveBeenCalledWith(7);
		expect(onRevert).not.toHaveBeenCalled();
	});

	test("blur with empty value calls onRevert", () => {
		const onCommit = vi.fn();
		const onRevert = vi.fn();
		render(
			<NumberField
				value=""
				onChange={vi.fn()}
				onCommit={onCommit}
				onRevert={onRevert}
				ariaLabel="Count"
			/>,
		);
		fireEvent.blur(screen.getByLabelText("Count"));
		expect(onRevert).toHaveBeenCalled();
		expect(onCommit).not.toHaveBeenCalled();
	});

	test("blur with value below 1 calls onRevert", () => {
		const onCommit = vi.fn();
		const onRevert = vi.fn();
		render(
			<NumberField
				value="0"
				onChange={vi.fn()}
				onCommit={onCommit}
				onRevert={onRevert}
				ariaLabel="Count"
			/>,
		);
		fireEvent.blur(screen.getByLabelText("Count"));
		expect(onRevert).toHaveBeenCalled();
		expect(onCommit).not.toHaveBeenCalled();
	});

	test("focus sets focused border color", () => {
		const { container } = render(
			<NumberField
				value="3"
				onChange={vi.fn()}
				onCommit={vi.fn()}
				onRevert={vi.fn()}
				ariaLabel="Count"
			/>,
		);
		const wrapper = container.firstElementChild as HTMLElement;
		fireEvent.focus(screen.getByLabelText("Count"));
		expect(wrapper.style.border).toContain("var(--accent)");
	});

	test("renders prefix when provided", () => {
		render(
			<NumberField
				value="3"
				onChange={vi.fn()}
				onCommit={vi.fn()}
				onRevert={vi.fn()}
				ariaLabel="Count"
				prefix="$"
			/>,
		);
		expect(screen.getByText("$")).toBeDefined();
	});

	test("uses custom width when provided", () => {
		const { container } = render(
			<NumberField
				value="3"
				onChange={vi.fn()}
				onCommit={vi.fn()}
				onRevert={vi.fn()}
				ariaLabel="Count"
				width={120}
			/>,
		);
		const wrapper = container.firstElementChild as HTMLElement;
		expect(wrapper.style.width).toBe("120px");
	});
});
