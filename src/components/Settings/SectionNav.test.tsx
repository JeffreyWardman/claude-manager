import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SectionNav } from "./SectionNav";

const items = [
	{ key: "a" as const, label: "Alpha" },
	{ key: "b" as const, label: "Beta" },
	{ key: "c" as const, label: "Gamma", hidden: true },
];

describe("SectionNav", () => {
	test("renders non-hidden items", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		expect(screen.getByRole("button", { name: "Alpha" })).toBeDefined();
		expect(screen.getByRole("button", { name: "Beta" })).toBeDefined();
	});

	test("excludes items with hidden=true", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		expect(screen.queryByRole("button", { name: "Gamma" })).toBeNull();
	});

	test("active item gets selected background and primary color", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		const active = screen.getByRole("button", { name: "Alpha" }) as HTMLButtonElement;
		expect(active.style.background).toBe("var(--item-selected)");
		expect(active.style.color).toBe("var(--text-primary)");
	});

	test("non-active items get muted color and no background", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		const inactive = screen.getByRole("button", { name: "Beta" }) as HTMLButtonElement;
		expect(inactive.style.color).toBe("var(--text-muted)");
		expect(inactive.style.background).toBe("none");
	});

	test("clicking an item calls onSelect with the key", () => {
		const onSelect = vi.fn();
		render(<SectionNav items={items} active="a" onSelect={onSelect} />);
		fireEvent.click(screen.getByRole("button", { name: "Beta" }));
		expect(onSelect).toHaveBeenCalledWith("b");
	});

	test("hovering inactive sets hover bg, leaving clears it", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		const inactive = screen.getByRole("button", { name: "Beta" }) as HTMLButtonElement;
		fireEvent.mouseEnter(inactive);
		expect(inactive.style.background).toBe("var(--item-hover)");
		fireEvent.mouseLeave(inactive);
		expect(inactive.style.background).toBe("none");
	});

	test("hover handlers are no-ops on the active item", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		const active = screen.getByRole("button", { name: "Alpha" }) as HTMLButtonElement;
		fireEvent.mouseEnter(active);
		expect(active.style.background).toBe("var(--item-selected)");
		fireEvent.mouseLeave(active);
		expect(active.style.background).toBe("var(--item-selected)");
	});

	test("active item exposes aria-current='page'; inactive items have no aria-current", () => {
		render(<SectionNav items={items} active="a" onSelect={vi.fn()} />);
		expect(screen.getByRole("button", { name: "Alpha" }).getAttribute("aria-current")).toBe("page");
		expect(screen.getByRole("button", { name: "Beta" }).getAttribute("aria-current")).toBeNull();
	});
});
