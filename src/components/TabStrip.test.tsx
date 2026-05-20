import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { TabStrip } from "./TabStrip";

const tabs = [
	{ id: "one" as const, label: "One" },
	{ id: "two" as const, label: "Two" },
	{ id: "three" as const, label: "Three", ariaLabel: "Third" },
];

describe("TabStrip", () => {
	test("renders default (minimal) variant with active tab styled", () => {
		render(<TabStrip tabs={tabs} active="one" onSelect={() => {}} ariaLabel="strip" />);
		const list = screen.getByRole("tablist", { name: "strip" });
		expect(list).toBeDefined();
		const active = screen.getByRole("tab", { name: "One" });
		expect(active.getAttribute("aria-selected")).toBe("true");
		expect((active as HTMLButtonElement).style.color).toBe("var(--text-secondary)");
		expect((active as HTMLButtonElement).style.fontWeight).toBe("600");
		expect((active as HTMLButtonElement).style.letterSpacing).toBe("0.04em");
		const inactive = screen.getByRole("tab", { name: "Two" });
		expect(inactive.getAttribute("aria-selected")).toBe("false");
		expect((inactive as HTMLButtonElement).style.color).toBe("var(--text-muted)");
		expect((inactive as HTMLButtonElement).style.fontWeight).toBe("400");
	});

	test("variant=underline applies primary/muted colors, border, weight 500", () => {
		render(
			<TabStrip tabs={tabs} active="two" onSelect={() => {}} variant="underline" fontSize={14} />,
		);
		const active = screen.getByRole("tab", { name: "Two" });
		expect((active as HTMLButtonElement).style.color).toBe("var(--text-primary)");
		expect((active as HTMLButtonElement).style.fontWeight).toBe("500");
		expect((active as HTMLButtonElement).style.borderBottom).toBe("2px solid var(--accent)");
		expect((active as HTMLButtonElement).style.fontSize).toBe("14px");
		const inactive = screen.getByRole("tab", { name: "One" });
		expect((inactive as HTMLButtonElement).style.borderBottom).toBe("2px solid transparent");
		expect((inactive as HTMLButtonElement).style.color).toBe("var(--text-muted)");
	});

	test("onSelect fires with tab id", () => {
		const onSelect = vi.fn();
		render(<TabStrip tabs={tabs} active="one" onSelect={onSelect} />);
		fireEvent.click(screen.getByRole("tab", { name: "Two" }));
		expect(onSelect).toHaveBeenCalledWith("two");
	});

	test("hover handlers do not crash and update color", () => {
		render(<TabStrip tabs={tabs} active="one" onSelect={() => {}} variant="underline" />);
		const inactive = screen.getByRole("tab", { name: "Two" });
		fireEvent.mouseEnter(inactive);
		expect((inactive as HTMLButtonElement).style.color).toBe("var(--text-primary)");
		fireEvent.mouseLeave(inactive);
		expect((inactive as HTMLButtonElement).style.color).toBe("var(--text-muted)");
	});

	test("hover in minimal variant uses secondary as hover color", () => {
		render(<TabStrip tabs={tabs} active="one" onSelect={() => {}} variant="minimal" />);
		const inactive = screen.getByRole("tab", { name: "Two" });
		fireEvent.mouseEnter(inactive);
		expect((inactive as HTMLButtonElement).style.color).toBe("var(--text-secondary)");
		fireEvent.mouseLeave(inactive);
		expect((inactive as HTMLButtonElement).style.color).toBe("var(--text-muted)");
	});

	test("ariaLabel from tab item is forwarded", () => {
		render(<TabStrip tabs={tabs} active="one" onSelect={() => {}} />);
		expect(screen.getByRole("tab", { name: "Third" })).toBeDefined();
	});

	test("containerStyle merges onto tablist", () => {
		render(
			<TabStrip
				tabs={tabs}
				active="one"
				onSelect={() => {}}
				containerStyle={{ gap: 12, padding: 4 }}
			/>,
		);
		const list = screen.getByRole("tablist");
		expect((list as HTMLDivElement).style.gap).toBe("12px");
	});

	test("fontSize defaults to 11 when omitted", () => {
		render(<TabStrip tabs={tabs} active="one" onSelect={() => {}} />);
		const tab = screen.getByRole("tab", { name: "One" });
		expect((tab as HTMLButtonElement).style.fontSize).toBe("11px");
	});
});
