import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { NewSessionModal } from "./NewSessionModal";

describe("NewSessionModal", () => {
	test("renders input with placeholder and Project path label", () => {
		render(<NewSessionModal cwds={[]} onConfirm={() => {}} onClose={() => {}} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		expect(input).toBeDefined();
		expect(input.placeholder).toBe("~/path/to/project");
	});

	test("typing in input updates value", () => {
		render(<NewSessionModal cwds={[]} onConfirm={() => {}} onClose={() => {}} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "/tmp/x" } });
		expect(input.value).toBe("/tmp/x");
	});

	test("Enter on custom typed path calls onConfirm + onClose", () => {
		const onConfirm = vi.fn();
		const onClose = vi.fn();
		render(<NewSessionModal cwds={[]} onConfirm={onConfirm} onClose={onClose} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "/tmp/proj" } });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).toHaveBeenCalledWith("/tmp/proj");
		expect(onClose).toHaveBeenCalled();
	});

	test("Enter with blank value does NOT confirm", () => {
		const onConfirm = vi.fn();
		const onClose = vi.fn();
		render(<NewSessionModal cwds={[]} onConfirm={onConfirm} onClose={onClose} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).not.toHaveBeenCalled();
	});

	test("recent cwds render as options", () => {
		render(
			<NewSessionModal
				cwds={["/Users/me/proj-a", "/Users/me/proj-b"]}
				onConfirm={() => {}}
				onClose={() => {}}
			/>,
		);
		const options = screen.getAllByRole("option");
		expect(options).toHaveLength(2);
	});

	test("dedupes duplicate cwds", () => {
		render(
			<NewSessionModal
				cwds={["/Users/me/a", "/Users/me/a", "/Users/me/b"]}
				onConfirm={() => {}}
				onClose={() => {}}
			/>,
		);
		expect(screen.getAllByRole("option")).toHaveLength(2);
	});

	test("Enter selects active option from list", () => {
		const onConfirm = vi.fn();
		render(
			<NewSessionModal
				cwds={["/Users/me/a", "/Users/me/b"]}
				onConfirm={onConfirm}
				onClose={() => {}}
			/>,
		);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).toHaveBeenCalledWith("/Users/me/a");
	});

	test("ArrowDown moves selection", () => {
		const onConfirm = vi.fn();
		render(
			<NewSessionModal
				cwds={["/Users/me/a", "/Users/me/b"]}
				onConfirm={onConfirm}
				onClose={() => {}}
			/>,
		);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).toHaveBeenCalledWith("/Users/me/b");
	});

	test("ArrowUp moves selection back up", () => {
		const onConfirm = vi.fn();
		render(
			<NewSessionModal
				cwds={["/Users/me/a", "/Users/me/b"]}
				onConfirm={onConfirm}
				onClose={() => {}}
			/>,
		);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "ArrowUp" });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).toHaveBeenCalledWith("/Users/me/a");
	});

	test("clicking an option confirms", () => {
		const onConfirm = vi.fn();
		const onClose = vi.fn();
		render(
			<NewSessionModal
				cwds={["/Users/me/a", "/Users/me/b"]}
				onConfirm={onConfirm}
				onClose={onClose}
			/>,
		);
		const options = screen.getAllByRole("option");
		fireEvent.click(options[1]);
		expect(onConfirm).toHaveBeenCalledWith("/Users/me/b");
		expect(onClose).toHaveBeenCalled();
	});

	test("typing filters cwds case-insensitively", () => {
		render(
			<NewSessionModal
				cwds={["/Users/me/alpha", "/Users/me/beta"]}
				onConfirm={() => {}}
				onClose={() => {}}
			/>,
		);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "ALPH" } });
		const opts = screen.getAllByRole("option");
		expect(opts).toHaveLength(1);
	});

	test("backdrop click triggers onClose", () => {
		const onClose = vi.fn();
		render(<NewSessionModal cwds={[]} onConfirm={() => {}} onClose={onClose} />);
		fireEvent.click(screen.getByRole("dialog"));
		expect(onClose).toHaveBeenCalled();
	});

	test("Escape key on backdrop triggers onClose", () => {
		const onClose = vi.fn();
		render(<NewSessionModal cwds={[]} onConfirm={() => {}} onClose={onClose} />);
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
		expect(onClose).toHaveBeenCalled();
	});

	test("empty-state Open or create button appears when no matches", () => {
		render(<NewSessionModal cwds={["/x/y"]} onConfirm={() => {}} onClose={() => {}} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "no-such-path" } });
		expect(screen.getByText("Open or create")).toBeDefined();
	});

	test("empty-state Open or create button confirms", () => {
		const onConfirm = vi.fn();
		render(<NewSessionModal cwds={[]} onConfirm={onConfirm} onClose={() => {}} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "/new/path" } });
		fireEvent.click(screen.getByText("Open or create"));
		expect(onConfirm).toHaveBeenCalledWith("/new/path");
	});

	test("mouseEnter sets activeIdx", () => {
		const onConfirm = vi.fn();
		render(
			<NewSessionModal
				cwds={["/Users/me/a", "/Users/me/b"]}
				onConfirm={onConfirm}
				onClose={() => {}}
			/>,
		);
		const opts = screen.getAllByRole("option");
		fireEvent.mouseEnter(opts[1]);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).toHaveBeenCalledWith("/Users/me/b");
	});

	test("input is wired to listbox via aria-controls and aria-activedescendant", () => {
		render(<NewSessionModal cwds={["/a", "/b"]} onConfirm={() => {}} onClose={() => {}} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		expect(input.getAttribute("aria-controls")).toBe("new-session-listbox");
		expect(input.getAttribute("aria-activedescendant")).toBe("new-session-opt-0");
		fireEvent.keyDown(input, { key: "ArrowDown" });
		expect(input.getAttribute("aria-activedescendant")).toBe("new-session-opt-1");
	});

	test("listbox + each option exposes stable ids", () => {
		render(<NewSessionModal cwds={["/a", "/b"]} onConfirm={() => {}} onClose={() => {}} />);
		expect(document.querySelector("#new-session-listbox")).toBeTruthy();
		expect(document.querySelector("#new-session-opt-0")).toBeTruthy();
		expect(document.querySelector("#new-session-opt-1")).toBeTruthy();
	});

	test("input drops aria-activedescendant when no suggestions match", () => {
		render(<NewSessionModal cwds={["/aaa"]} onConfirm={() => {}} onClose={() => {}} />);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.change(input, { target: { value: "zzz" } });
		expect(input.getAttribute("aria-activedescendant")).toBeNull();
	});

	test("aria-activedescendant clamps to last valid option after filter narrows", () => {
		// Regression for Round-22 audit: after ArrowDown(s), typing a query that
		// shrinks `filtered` below the prior `activeIdx` used to leave
		// aria-activedescendant pointing at a non-existent option id.
		render(
			<NewSessionModal
				cwds={["/proj/alpha", "/proj/beta", "/proj/gamma"]}
				onConfirm={() => {}}
				onClose={() => {}}
			/>,
		);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "ArrowDown" });
		expect(input.getAttribute("aria-activedescendant")).toBe("new-session-opt-2");
		// Filter to a single match — activeIdx (=2) would now be out of bounds.
		fireEvent.change(input, { target: { value: "alpha" } });
		expect(input.getAttribute("aria-activedescendant")).toBe("new-session-opt-0");
	});

	test("Enter after filter-narrow confirms the clamped active option", () => {
		const onConfirm = vi.fn();
		render(
			<NewSessionModal
				cwds={["/proj/alpha", "/proj/beta", "/proj/gamma"]}
				onConfirm={onConfirm}
				onClose={() => {}}
			/>,
		);
		const input = screen.getByLabelText("Project path") as HTMLInputElement;
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.change(input, { target: { value: "alpha" } });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onConfirm).toHaveBeenCalledWith("/proj/alpha");
	});
});
