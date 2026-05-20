import { describe, expect, test } from "vitest";
import { hoverColor, iconBtn, mutedHoverHandlers, popoverPanelStyle, sectionLabel } from "./styles";

function makeEvent() {
	return {
		currentTarget: { style: {} as { color?: string } },
	} as unknown as React.MouseEvent<HTMLElement>;
}

describe("styles - hoverColor", () => {
	test("onMouseEnter sets the hover color on the current target", () => {
		const handlers = hoverColor("red", "blue");
		const e = makeEvent();
		handlers.onMouseEnter(e);
		expect((e.currentTarget as HTMLElement).style.color).toBe("blue");
	});

	test("onMouseLeave restores the base color", () => {
		const handlers = hoverColor("red", "blue");
		const e = makeEvent();
		handlers.onMouseLeave(e);
		expect((e.currentTarget as HTMLElement).style.color).toBe("red");
	});

	test("each call returns a fresh handler object", () => {
		const a = hoverColor("a", "b");
		const b = hoverColor("a", "b");
		expect(a).not.toBe(b);
		expect(a.onMouseEnter).not.toBe(b.onMouseEnter);
	});

	test("works with CSS variable strings", () => {
		const handlers = hoverColor("var(--text-muted)", "var(--text-primary)");
		const e = makeEvent();
		handlers.onMouseEnter(e);
		expect((e.currentTarget as HTMLElement).style.color).toBe("var(--text-primary)");
		handlers.onMouseLeave(e);
		expect((e.currentTarget as HTMLElement).style.color).toBe("var(--text-muted)");
	});
});

describe("styles - mutedHoverHandlers", () => {
	test("toggles between muted and secondary", () => {
		const e = makeEvent();
		mutedHoverHandlers.onMouseEnter(e);
		expect((e.currentTarget as HTMLElement).style.color).toBe("var(--text-secondary)");
		mutedHoverHandlers.onMouseLeave(e);
		expect((e.currentTarget as HTMLElement).style.color).toBe("var(--text-muted)");
	});
});

describe("styles - static style objects", () => {
	test("iconBtn defines expected button defaults", () => {
		expect(iconBtn.background).toBe("none");
		expect(iconBtn.border).toBe("none");
		expect(iconBtn.cursor).toBe("pointer");
		expect(iconBtn.minHeight).toBe(24);
		expect(iconBtn.minWidth).toBe(24);
	});

	test("sectionLabel defines uppercase label style", () => {
		expect(sectionLabel.fontSize).toBe(10);
		expect(sectionLabel.fontWeight).toBe(600);
		expect(sectionLabel.letterSpacing).toBe("0.06em");
	});

	test("popoverPanelStyle is a floating panel", () => {
		expect(popoverPanelStyle.background).toBe("var(--bg-sidebar)");
		expect(popoverPanelStyle.borderRadius).toBe(6);
		expect(popoverPanelStyle.zIndex).toBe(1000);
	});
});
