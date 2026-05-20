import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { ChipButton } from "./ChipButton";

describe("ChipButton", () => {
	test("renders children and default props (inactive, compact, enabled)", () => {
		render(
			<ChipButton active={false} onClick={() => {}}>
				Hello
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "Hello" });
		expect(btn).toBeDefined();
		expect(btn.getAttribute("aria-pressed")).toBe("false");
		expect((btn as HTMLButtonElement).disabled).toBe(false);
		expect((btn as HTMLButtonElement).style.fontSize).toBe("10px");
		expect((btn as HTMLButtonElement).style.textDecoration).toBe("none");
	});

	test("active=true sets aria-pressed and accent background", () => {
		render(
			<ChipButton active={true} onClick={() => {}}>
				On
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "On" });
		expect(btn.getAttribute("aria-pressed")).toBe("true");
		expect((btn as HTMLButtonElement).style.background).toBe("var(--accent)");
		expect((btn as HTMLButtonElement).style.color).toBe("var(--bg-main)");
	});

	test("inactive uses bg-main background and muted text", () => {
		render(
			<ChipButton active={false} onClick={() => {}}>
				Off
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "Off" });
		expect((btn as HTMLButtonElement).style.background).toBe("var(--bg-main)");
		expect((btn as HTMLButtonElement).style.color).toBe("var(--text-muted)");
	});

	test("size=default uses 11px font", () => {
		render(
			<ChipButton active={false} onClick={() => {}} size="default">
				Big
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "Big" });
		expect((btn as HTMLButtonElement).style.fontSize).toBe("11px");
	});

	test("disabled prevents click handler and applies muted styling", () => {
		const onClick = vi.fn();
		render(
			<ChipButton active={false} onClick={onClick} disabled={true}>
				Nope
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "Nope" });
		expect((btn as HTMLButtonElement).disabled).toBe(true);
		expect((btn as HTMLButtonElement).style.cursor).toBe("not-allowed");
		expect((btn as HTMLButtonElement).style.textDecoration).toBe("line-through");
		expect((btn as HTMLButtonElement).style.color).toBe("var(--text-very-muted)");
		fireEvent.click(btn);
		expect(onClick).not.toHaveBeenCalled();
	});

	test("disabled+active still uses bg-main text color (active branch wins)", () => {
		render(
			<ChipButton active={true} onClick={() => {}} disabled={true}>
				ActiveDisabled
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "ActiveDisabled" });
		expect((btn as HTMLButtonElement).style.color).toBe("var(--bg-main)");
	});

	test("onClick fires when enabled", () => {
		const onClick = vi.fn();
		render(
			<ChipButton active={false} onClick={onClick}>
				Click
			</ChipButton>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Click" }));
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	test("title and ariaLabel are forwarded", () => {
		render(
			<ChipButton active={false} onClick={() => {}} title="tip" ariaLabel="al">
				X
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "al" });
		expect(btn.getAttribute("title")).toBe("tip");
	});

	test("custom style merges and overrides", () => {
		render(
			<ChipButton active={false} onClick={() => {}} style={{ minHeight: 40 }}>
				Y
			</ChipButton>,
		);
		const btn = screen.getByRole("button", { name: "Y" });
		expect((btn as HTMLButtonElement).style.minHeight).toBe("40px");
	});
});
