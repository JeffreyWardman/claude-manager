import { renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFocusTrap } from "./useFocusTrap";

function fireKey(key: string, opts: { shiftKey?: boolean } = {}): KeyboardEvent {
	const ev = new KeyboardEvent("keydown", {
		key,
		shiftKey: opts.shiftKey ?? false,
		bubbles: true,
		cancelable: true,
	});
	window.dispatchEvent(ev);
	return ev;
}

function mountDialog(): {
	dialog: HTMLDivElement;
	first: HTMLButtonElement;
	last: HTMLButtonElement;
	middle: HTMLButtonElement;
} {
	const dialog = document.createElement("div");
	const first = document.createElement("button");
	first.textContent = "first";
	const middle = document.createElement("button");
	middle.textContent = "middle";
	const last = document.createElement("button");
	last.textContent = "last";
	dialog.append(first, middle, last);
	document.body.append(dialog);
	return { dialog, first, last, middle };
}

describe("useFocusTrap", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});
	afterEach(() => {
		document.body.innerHTML = "";
	});

	test("Escape calls onEscape", () => {
		const dialog = document.createElement("div");
		document.body.append(dialog);
		const onEscape = vi.fn();
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref, onEscape);
		});
		fireKey("Escape");
		expect(onEscape).toHaveBeenCalledTimes(1);
	});

	test("Escape with no onEscape is a no-op", () => {
		const dialog = document.createElement("div");
		document.body.append(dialog);
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		expect(() => fireKey("Escape")).not.toThrow();
	});

	test("Tab on last focusable wraps to first", () => {
		const { dialog, first, last } = mountDialog();
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		last.focus();
		expect(document.activeElement).toBe(last);
		fireKey("Tab");
		expect(document.activeElement).toBe(first);
	});

	test("Shift+Tab on first wraps to last", () => {
		const { dialog, first, last } = mountDialog();
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		first.focus();
		fireKey("Tab", { shiftKey: true });
		expect(document.activeElement).toBe(last);
	});

	test("Tab in the middle does not interfere", () => {
		const { dialog, middle, first, last } = mountDialog();
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		middle.focus();
		fireKey("Tab");
		// Native tab behaviour applies; focus is unchanged since jsdom doesn't move it.
		expect(document.activeElement).toBe(middle);
		expect(document.activeElement).not.toBe(first);
		expect(document.activeElement).not.toBe(last);
	});

	test("excludes disabled buttons and aria-hidden elements", () => {
		const dialog = document.createElement("div");
		const disabled = document.createElement("button");
		disabled.disabled = true;
		const hidden = document.createElement("button");
		hidden.setAttribute("aria-hidden", "true");
		const real = document.createElement("button");
		real.textContent = "only-real";
		dialog.append(disabled, hidden, real);
		document.body.append(dialog);

		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		real.focus();
		// real is both first and last (only focusable) — Tab should wrap to itself.
		fireKey("Tab");
		expect(document.activeElement).toBe(real);
		fireKey("Tab", { shiftKey: true });
		expect(document.activeElement).toBe(real);
	});

	test("dialog with no focusables: Tab is a no-op", () => {
		const dialog = document.createElement("div");
		document.body.append(dialog);
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		expect(() => fireKey("Tab")).not.toThrow();
	});

	test("dialogRef.current null: Tab is a no-op", () => {
		renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(null);
			useFocusTrap(ref);
		});
		expect(() => fireKey("Tab")).not.toThrow();
	});

	test("restores previously-focused element on unmount", () => {
		const trigger = document.createElement("button");
		trigger.textContent = "trigger";
		document.body.append(trigger);
		trigger.focus();
		expect(document.activeElement).toBe(trigger);

		const dialog = document.createElement("div");
		const inner = document.createElement("button");
		dialog.append(inner);
		document.body.append(dialog);

		const { unmount } = renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		inner.focus();
		expect(document.activeElement).toBe(inner);
		unmount();
		expect(document.activeElement).toBe(trigger);
	});

	test("unmount with no previously-focused element does not throw", () => {
		(document.activeElement as HTMLElement | null)?.blur?.();
		// Force activeElement to be body (non-HTMLElement-instance branch is unlikely in jsdom).
		const dialog = document.createElement("div");
		document.body.append(dialog);
		const { unmount } = renderHook(() => {
			const ref = useRef<HTMLDivElement | null>(dialog);
			useFocusTrap(ref);
		});
		expect(() => unmount()).not.toThrow();
	});

	test("latest onEscape callback wins (ref pattern)", () => {
		const dialog = document.createElement("div");
		document.body.append(dialog);
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = renderHook(
			(cb?: () => void) => {
				const ref = useRef<HTMLDivElement | null>(dialog);
				useFocusTrap(ref, cb);
			},
			{ initialProps: first },
		);
		rerender(second);
		fireKey("Escape");
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);
	});
});
