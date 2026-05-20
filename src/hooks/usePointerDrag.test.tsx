import { act, renderHook } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { usePointerDrag } from "./usePointerDrag";

function makeStartEvent(): React.MouseEvent {
	return { preventDefault: vi.fn() } as unknown as React.MouseEvent;
}

function dispatchMove(clientX = 10, clientY = 20): MouseEvent {
	const ev = new MouseEvent("mousemove", { clientX, clientY, bubbles: true });
	window.dispatchEvent(ev);
	return ev;
}

function dispatchUp(): void {
	window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
}

describe("usePointerDrag", () => {
	beforeEach(() => {
		document.body.className = "";
		document.body.style.cursor = "";
		document.body.style.userSelect = "";
	});
	afterEach(() => {
		document.body.className = "";
		document.body.style.cursor = "";
		document.body.style.userSelect = "";
	});

	test("start installs mousemove/mouseup, sets body cursor + class, calls preventDefault", () => {
		const onMove = vi.fn();
		const onEnd = vi.fn();
		const { result } = renderHook(() =>
			usePointerDrag({ cursor: "col-resize", bodyClass: "dragging", onMove, onEnd }),
		);
		const startEv = makeStartEvent();
		act(() => result.current(startEv));
		expect(startEv.preventDefault).toHaveBeenCalled();
		expect(document.body.style.cursor).toBe("col-resize");
		expect(document.body.style.userSelect).toBe("none");
		expect(document.body.classList.contains("dragging")).toBe(true);
	});

	test("onMove fires once per mousemove event", () => {
		const onMove = vi.fn();
		const { result } = renderHook(() => usePointerDrag({ onMove }));
		act(() => result.current(makeStartEvent()));
		const m1 = dispatchMove(5, 5);
		const m2 = dispatchMove(8, 9);
		expect(onMove).toHaveBeenCalledTimes(2);
		expect(onMove).toHaveBeenNthCalledWith(1, m1);
		expect(onMove).toHaveBeenNthCalledWith(2, m2);
	});

	test("onEnd fires on mouseup and listeners are removed", () => {
		const onMove = vi.fn();
		const onEnd = vi.fn();
		const { result } = renderHook(() =>
			usePointerDrag({ cursor: "row-resize", bodyClass: "dragging", onMove, onEnd }),
		);
		act(() => result.current(makeStartEvent()));
		dispatchUp();
		expect(onEnd).toHaveBeenCalledTimes(1);
		// After cleanup, further mousemove must not invoke onMove.
		onMove.mockClear();
		dispatchMove();
		expect(onMove).not.toHaveBeenCalled();
	});

	test("body cursor and class restored after mouseup", () => {
		const { result } = renderHook(() =>
			usePointerDrag({ cursor: "col-resize", bodyClass: "dragging", onMove: vi.fn() }),
		);
		act(() => result.current(makeStartEvent()));
		expect(document.body.style.cursor).toBe("col-resize");
		expect(document.body.classList.contains("dragging")).toBe(true);
		dispatchUp();
		expect(document.body.style.cursor).toBe("");
		expect(document.body.style.userSelect).toBe("");
		expect(document.body.classList.contains("dragging")).toBe(false);
	});

	test("default bodyClass is resizing-sidebar", () => {
		const { result } = renderHook(() => usePointerDrag({ onMove: vi.fn() }));
		act(() => result.current(makeStartEvent()));
		expect(document.body.classList.contains("resizing-sidebar")).toBe(true);
		dispatchUp();
		expect(document.body.classList.contains("resizing-sidebar")).toBe(false);
	});

	test("no cursor option: body styles untouched but class still added", () => {
		const { result } = renderHook(() => usePointerDrag({ bodyClass: "dragging", onMove: vi.fn() }));
		act(() => result.current(makeStartEvent()));
		expect(document.body.style.cursor).toBe("");
		expect(document.body.style.userSelect).toBe("");
		expect(document.body.classList.contains("dragging")).toBe(true);
	});

	test("re-entrant start cleans up prior drag (no orphan listeners)", () => {
		const onMove = vi.fn();
		const onEnd = vi.fn();
		const { result } = renderHook(() => usePointerDrag({ cursor: "col-resize", onMove, onEnd }));
		act(() => result.current(makeStartEvent()));
		act(() => result.current(makeStartEvent())); // re-entrant
		// Single dispatched move should fire onMove exactly once (not twice).
		dispatchMove();
		expect(onMove).toHaveBeenCalledTimes(1);
		// onEnd should NOT have been triggered by the re-entrant cleanup
		// (cleanup() is called directly, bypassing the `up` wrapper that calls onEnd).
		expect(onEnd).not.toHaveBeenCalled();
	});

	test("unmount mid-drag cleans up active drag", () => {
		const onMove = vi.fn();
		const { result, unmount } = renderHook(() =>
			usePointerDrag({ cursor: "col-resize", bodyClass: "dragging", onMove }),
		);
		act(() => result.current(makeStartEvent()));
		expect(document.body.classList.contains("dragging")).toBe(true);
		unmount();
		expect(document.body.classList.contains("dragging")).toBe(false);
		expect(document.body.style.cursor).toBe("");
		// Subsequent mousemove must not invoke onMove.
		dispatchMove();
		expect(onMove).not.toHaveBeenCalled();
	});

	test("unmount with no active drag is a no-op", () => {
		const { unmount } = renderHook(() => usePointerDrag({ onMove: vi.fn() }));
		expect(() => unmount()).not.toThrow();
	});

	test("onEnd is optional", () => {
		const { result } = renderHook(() => usePointerDrag({ onMove: vi.fn() }));
		act(() => result.current(makeStartEvent()));
		expect(() => dispatchUp()).not.toThrow();
	});
});
