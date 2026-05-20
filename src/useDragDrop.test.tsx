import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { clearDragPayload } from "./dragState";
import { useDragDrop } from "./useDragDrop";

interface MakeSourceArgs {
	type: "session" | "pane" | "group";
	id?: string;
	idx?: number;
	label?: string;
}

function makeSource(args: MakeSourceArgs): HTMLDivElement {
	const el = document.createElement("div");
	el.setAttribute("data-drag", args.type);
	if (args.id !== undefined) {
		el.setAttribute("data-drag-id", args.id);
	}
	if (args.idx !== undefined) {
		el.setAttribute("data-drag-idx", String(args.idx));
	}
	if (args.label) {
		el.setAttribute("data-drag-label", args.label);
	}
	document.body.appendChild(el);
	return el;
}

interface MakeTargetArgs {
	type: "group-slot" | "group-header" | "new-group" | "ungroup" | "session" | "grid-slot";
	groupId?: string;
	slotIdx?: number;
	sessionId?: string;
	gridIdx?: number;
}

function makeTarget(args: MakeTargetArgs): HTMLDivElement {
	const el = document.createElement("div");
	el.setAttribute("data-drop", args.type);
	if (args.groupId !== undefined) {
		el.setAttribute("data-group-id", args.groupId);
	}
	if (args.slotIdx !== undefined) {
		el.setAttribute("data-slot-idx", String(args.slotIdx));
	}
	if (args.sessionId !== undefined) {
		el.setAttribute("data-session-id", args.sessionId);
	}
	if (args.gridIdx !== undefined) {
		el.setAttribute("data-grid-idx", String(args.gridIdx));
	}
	document.body.appendChild(el);
	return el;
}

function pointerEvent(
	type: string,
	opts: { clientX: number; clientY: number; buttons?: number; target?: HTMLElement } = {
		clientX: 0,
		clientY: 0,
	},
): PointerEvent {
	const ev = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
	Object.defineProperty(ev, "clientX", { value: opts.clientX });
	Object.defineProperty(ev, "clientY", { value: opts.clientY });
	Object.defineProperty(ev, "buttons", { value: opts.buttons ?? 1 });
	Object.defineProperty(ev, "target", {
		value: opts.target ?? document.body,
		configurable: true,
	});
	return ev;
}

function makeHandlers() {
	return {
		onDropToGroupSlot: vi.fn(),
		onAddToGroup: vi.fn(),
		onRemoveFromGroup: vi.fn(),
		onCreateGroupFromSessions: vi.fn(),
		onCreateGroupWithSession: vi.fn(),
		onDropToGridSlot: vi.fn(),
		onSwapGridSlots: vi.fn(),
		onActivateGroupAtSlot: vi.fn(),
		onReorderGroup: vi.fn(),
	};
}

function fromPoint(el: HTMLElement): void {
	document.elementFromPoint = () => el;
}

beforeEach(() => {
	document.body.innerHTML = "";
	document.body.className = "";
	document.body.style.cssText = "";
	clearDragPayload();
});

afterEach(() => {
	document.body.innerHTML = "";
	document.body.className = "";
	document.body.style.cssText = "";
	clearDragPayload();
});

describe("useDragDrop - lifecycle", () => {
	test("attaches and detaches pointer listeners", () => {
		const addSpy = vi.spyOn(document, "addEventListener");
		const removeSpy = vi.spyOn(document, "removeEventListener");
		const { unmount } = renderHook(() => useDragDrop(makeHandlers()));
		expect(addSpy).toHaveBeenCalledWith("pointermove", expect.any(Function));
		expect(addSpy).toHaveBeenCalledWith("pointerup", expect.any(Function));
		unmount();
		expect(removeSpy).toHaveBeenCalledWith("pointermove", expect.any(Function));
		expect(removeSpy).toHaveBeenCalledWith("pointerup", expect.any(Function));
		addSpy.mockRestore();
		removeSpy.mockRestore();
	});

	test("isDragging starts false", () => {
		const { result } = renderHook(() => useDragDrop(makeHandlers()));
		expect(result.current.isDragging).toBe(false);
	});

	test("pointermove without button held is a no-op", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, buttons: 0 }));
		expect(document.body.classList.contains("dragging")).toBe(false);
	});

	test("pointermove with no source under cursor is a no-op", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 1, clientY: 1, buttons: 1 }));
		expect(document.body.classList.contains("dragging")).toBe(false);
	});

	test("suppresses drag while resizing-sidebar", () => {
		document.body.classList.add("resizing-sidebar");
		renderHook(() => useDragDrop(makeHandlers()));
		const src = makeSource({ type: "session", id: "x" });
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		expect(document.body.classList.contains("dragging")).toBe(false);
	});

	test("ignores unknown drag types", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		const src = document.createElement("div");
		src.setAttribute("data-drag", "bogus");
		document.body.appendChild(src);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 100, clientY: 0, target: src }));
		expect(document.body.classList.contains("dragging")).toBe(false);
	});
});

describe("useDragDrop - session drops", () => {
	test("session → group-slot fires onDropToGroupSlot + activate", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "sess-1", label: "S" });
		const target = makeTarget({ type: "group-slot", groupId: "g1", slotIdx: 2 });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onDropToGroupSlot).toHaveBeenCalledWith("g1", 2, "sess-1");
		expect(handlers.onActivateGroupAtSlot).toHaveBeenCalledWith("g1", 2);
	});

	test("session → group-header fires onAddToGroup + activate at slot 0", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "sess-1" });
		const target = makeTarget({ type: "group-header", groupId: "g7" });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onAddToGroup).toHaveBeenCalledWith("g7", "sess-1");
		expect(handlers.onActivateGroupAtSlot).toHaveBeenCalledWith("g7", 0);
	});

	test("session → new-group fires onCreateGroupWithSession", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "sess-1" });
		const target = makeTarget({ type: "new-group" });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onCreateGroupWithSession).toHaveBeenCalledWith("sess-1");
	});

	test("session → ungroup fires onRemoveFromGroup", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "sess-1" });
		const target = makeTarget({ type: "ungroup" });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onRemoveFromGroup).toHaveBeenCalledWith("sess-1");
	});

	test("session → other session fires onCreateGroupFromSessions", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "a" });
		const target = makeTarget({ type: "session", sessionId: "b" });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onCreateGroupFromSessions).toHaveBeenCalledWith("a", "b");
	});

	test("session dropped on itself does NOT create a group", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "a" });
		const target = makeTarget({ type: "session", sessionId: "a" });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onCreateGroupFromSessions).not.toHaveBeenCalled();
	});

	test("session → grid-slot fires onDropToGridSlot", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "x" });
		const target = makeTarget({ type: "grid-slot", gridIdx: 3 });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onDropToGridSlot).toHaveBeenCalledWith(3, "x");
	});
});

describe("useDragDrop - pane swap", () => {
	test("pane → different grid-slot fires onSwapGridSlots", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "pane", idx: 0 });
		const target = makeTarget({ type: "grid-slot", gridIdx: 1 });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onSwapGridSlots).toHaveBeenCalledWith(0, 1);
	});

	test("pane → same grid-slot does not swap", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "pane", idx: 2 });
		const target = makeTarget({ type: "grid-slot", gridIdx: 2 });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onSwapGridSlots).not.toHaveBeenCalled();
	});
});

describe("useDragDrop - group reorder", () => {
	test("group → different group-header fires onReorderGroup with above", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "group", id: "g1" });
		const target = makeTarget({ type: "group-header", groupId: "g2" });
		target.getBoundingClientRect = () =>
			({ top: 100, bottom: 200, left: 0, right: 100, height: 100, width: 100 }) as DOMRect;
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 110, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 110, target }));
		expect(handlers.onReorderGroup).toHaveBeenCalledWith("g1", "g2", true);
	});

	test("group → same group-header is a no-op", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "group", id: "g1" });
		const target = makeTarget({ type: "group-header", groupId: "g1" });
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50, target }));
		expect(handlers.onReorderGroup).not.toHaveBeenCalled();
	});

	test("group drag over group-header shows insert line", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		const src = makeSource({ type: "group", id: "g1" });
		const target = makeTarget({ type: "group-header", groupId: "g2" });
		target.getBoundingClientRect = () =>
			({ top: 100, bottom: 200, left: 0, right: 100, height: 100, width: 100 }) as DOMRect;
		fromPoint(target);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 110, target: src }));
		// Insert line is a div with accent background, appended to body.
		const candidates = Array.from(document.body.children).filter(
			(c) => c.tagName === "DIV" && (c as HTMLElement).style.background.includes("var(--accent)"),
		);
		expect(candidates.length).toBe(1);
	});
});

describe("useDragDrop - cleanup paths", () => {
	test("pointermove with buttons=0 after starting cleans up stuck state", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		const src = makeSource({ type: "session", id: "x" });
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		// User clicked elsewhere, button release missed.
		document.dispatchEvent(
			pointerEvent("pointermove", { clientX: 10, clientY: 10, buttons: 0, target: src }),
		);
		expect(document.body.classList.contains("dragging")).toBe(false);
		expect(document.body.style.userSelect).toBe("");
	});

	test("threshold not crossed: pointerup just clears, no callbacks fire", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "x" });
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 1, clientY: 1, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 1, clientY: 1, target: src }));
		expect(document.body.classList.contains("dragging")).toBe(false);
		for (const fn of Object.values(handlers)) {
			expect(fn).not.toHaveBeenCalled();
		}
	});

	test("pointerup with no drop target is a no-op (cleanup only)", () => {
		const handlers = makeHandlers();
		renderHook(() => useDragDrop(handlers));
		const src = makeSource({ type: "session", id: "x" });
		document.elementFromPoint = () => null;
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 50, clientY: 50 }));
		expect(document.body.classList.contains("dragging")).toBe(false);
		for (const fn of Object.values(handlers)) {
			expect(fn).not.toHaveBeenCalled();
		}
	});

	test("pointerup with no startPos is a no-op", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		document.dispatchEvent(pointerEvent("pointerup", { clientX: 0, clientY: 0 }));
		expect(document.body.classList.contains("dragging")).toBe(false);
	});
});

describe("useDragDrop - drag-over highlight", () => {
	test("drag-over class applied to current target and cleared when changing", () => {
		renderHook(() => useDragDrop(makeHandlers()));
		const src = makeSource({ type: "session", id: "x" });
		const tA = makeTarget({ type: "group-slot", groupId: "g", slotIdx: 0 });
		const tB = makeTarget({ type: "group-slot", groupId: "g", slotIdx: 1 });
		fromPoint(tA);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 0, clientY: 0, target: src }));
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 50, clientY: 50, target: src }));
		expect(tA.classList.contains("drag-over")).toBe(true);
		fromPoint(tB);
		document.dispatchEvent(pointerEvent("pointermove", { clientX: 60, clientY: 60, target: src }));
		expect(tA.classList.contains("drag-over")).toBe(false);
		expect(tB.classList.contains("drag-over")).toBe(true);
	});
});
