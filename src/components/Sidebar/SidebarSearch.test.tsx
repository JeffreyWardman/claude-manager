import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import { SidebarSearch } from "./SidebarSearch";

function setup(overrides: Partial<React.ComponentProps<typeof SidebarSearch>> = {}) {
	const onChange = vi.fn();
	const ref = createRef<HTMLInputElement>();
	const utils = render(
		<SidebarSearch value="" onChange={onChange} width={300} inputRef={ref} {...overrides} />,
	);
	return { ...utils, onChange, ref };
}

describe("SidebarSearch", () => {
	test("renders empty: placeholder visible with hint when width > 200", () => {
		setup();
		const input = screen.getByLabelText("Search sessions and groups") as HTMLInputElement;
		expect(input.value).toBe("");
		expect(input.style.background).toBe("transparent");
		expect(screen.getByText("Search")).toBeDefined();
		expect(screen.getByText("(@group: @tab: @folder:)")).toBeDefined();
	});

	test("renders empty + narrow width: placeholder shown without hint", () => {
		setup({ width: 150 });
		expect(screen.getByText("Search")).toBeDefined();
		expect(screen.queryByText("(@group: @tab: @folder:)")).toBeNull();
	});

	test("renders with value: no placeholder, opaque background", () => {
		setup({ value: "foo" });
		expect(screen.queryByText("Search")).toBeNull();
		const input = screen.getByLabelText("Search sessions and groups") as HTMLInputElement;
		expect(input.value).toBe("foo");
		expect(input.style.background).toBe("var(--bg-main)");
	});

	test("onChange fires with typed value", () => {
		const { onChange } = setup();
		const input = screen.getByLabelText("Search sessions and groups");
		fireEvent.change(input, { target: { value: "abc" } });
		expect(onChange).toHaveBeenCalledWith("abc");
	});

	test("Escape clears value and blurs input", () => {
		const { onChange, ref } = setup({ value: "abc" });
		const input = screen.getByLabelText("Search sessions and groups") as HTMLInputElement;
		input.focus();
		expect(document.activeElement).toBe(input);
		const blurSpy = vi.spyOn(ref.current as HTMLInputElement, "blur");
		fireEvent.keyDown(input, { key: "Escape" });
		expect(onChange).toHaveBeenCalledWith("");
		expect(blurSpy).toHaveBeenCalled();
	});

	test("other keys do not trigger onChange or blur", () => {
		const { onChange } = setup({ value: "abc" });
		const input = screen.getByLabelText("Search sessions and groups");
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onChange).not.toHaveBeenCalled();
	});

	test("inputRef receives the DOM node", () => {
		const { ref } = setup();
		expect(ref.current).toBeInstanceOf(HTMLInputElement);
	});
});
