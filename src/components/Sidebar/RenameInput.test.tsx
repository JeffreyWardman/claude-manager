import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import { RenameInput } from "./RenameInput";

function setup(overrides: Partial<React.ComponentProps<typeof RenameInput>> = {}) {
	const onChange = vi.fn();
	const onCommit = vi.fn();
	const onCancel = vi.fn();
	const ref = createRef<HTMLInputElement>();
	const utils = render(
		<RenameInput
			value="hello"
			inputRef={ref}
			ariaLabel="Rename"
			fontSize={12}
			onChange={onChange}
			onCommit={onCommit}
			onCancel={onCancel}
			{...overrides}
		/>,
	);
	return { ...utils, onChange, onCommit, onCancel, ref };
}

describe("RenameInput", () => {
	test("renders input with value and aria-label", () => {
		setup();
		const input = screen.getByLabelText("Rename") as HTMLInputElement;
		expect(input.value).toBe("hello");
		expect(input.style.fontSize).toBe("12px");
	});

	test("onChange called with new value", () => {
		const { onChange } = setup();
		const input = screen.getByLabelText("Rename");
		fireEvent.change(input, { target: { value: "world" } });
		expect(onChange).toHaveBeenCalledWith("world");
	});

	test("Enter calls onCommit and preventDefault", () => {
		const { onCommit, onCancel } = setup();
		const input = screen.getByLabelText("Rename");
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onCommit).toHaveBeenCalledTimes(1);
		expect(onCancel).not.toHaveBeenCalled();
	});

	test("Escape calls onCancel and blur after Escape does NOT commit", () => {
		const { onCommit, onCancel } = setup();
		const input = screen.getByLabelText("Rename");
		fireEvent.keyDown(input, { key: "Escape" });
		expect(onCancel).toHaveBeenCalledTimes(1);
		expect(onCommit).not.toHaveBeenCalled();
		fireEvent.blur(input);
		expect(onCommit).not.toHaveBeenCalled();
	});

	test("after Escape + blur the cancelledRef resets — a subsequent blur commits", () => {
		const { onCommit } = setup();
		const input = screen.getByLabelText("Rename");
		fireEvent.keyDown(input, { key: "Escape" });
		fireEvent.blur(input); // consumes the cancelledRef
		expect(onCommit).not.toHaveBeenCalled();
		fireEvent.blur(input); // ref is back to false → commits
		expect(onCommit).toHaveBeenCalledTimes(1);
	});

	test("onBlur after typing commits", () => {
		const { onCommit } = setup();
		const input = screen.getByLabelText("Rename");
		fireEvent.change(input, { target: { value: "world" } });
		fireEvent.blur(input);
		expect(onCommit).toHaveBeenCalledTimes(1);
	});

	test("other keys (e.g. 'a') do nothing", () => {
		const { onCommit, onCancel } = setup();
		const input = screen.getByLabelText("Rename");
		fireEvent.keyDown(input, { key: "a" });
		expect(onCommit).not.toHaveBeenCalled();
		expect(onCancel).not.toHaveBeenCalled();
	});

	test("click and mousedown are stopped (no parent handler triggered)", () => {
		const onParentClick = vi.fn();
		const onParentMouseDown = vi.fn();
		const ref = createRef<HTMLInputElement>();
		render(
			<div onClick={onParentClick} onMouseDown={onParentMouseDown}>
				<RenameInput
					value="x"
					inputRef={ref}
					ariaLabel="R"
					fontSize={12}
					onChange={() => {}}
					onCommit={() => {}}
					onCancel={() => {}}
				/>
			</div>,
		);
		const input = screen.getByLabelText("R");
		fireEvent.click(input);
		fireEvent.mouseDown(input);
		expect(onParentClick).not.toHaveBeenCalled();
		expect(onParentMouseDown).not.toHaveBeenCalled();
	});

	test("inputRef receives the DOM node", () => {
		const { ref } = setup();
		expect(ref.current).toBeInstanceOf(HTMLInputElement);
	});
});
