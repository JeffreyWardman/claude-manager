import { useEffect, useRef, useState } from "react";
import { clearDragPayload, getDragPayload, setDragPayload } from "./dragState";

const DRAG_THRESHOLD = 5;

interface DragDropHandlers {
	onDropToGroupSlot: (groupId: string, slotIdx: number, sessionId: string) => void;
	onAddToGroup: (groupId: string, sessionId: string) => void;
	onRemoveFromGroup: (sessionId: string) => void;
	onCreateGroupFromSessions: (a: string, b: string) => void;
	onCreateGroupWithSession: (sessionId: string) => void;
	onDropToGridSlot: (slotIdx: number, sessionId: string) => void;
	onSwapGridSlots: (fromIdx: number, toIdx: number) => void;
	onActivateGroupAtSlot: (groupId: string, slotIdx: number) => void;
	onReorderGroup: (fromId: string, toId: string, above: boolean) => void;
}

function findDropTarget(x: number, y: number): Element | null {
	const el = document.elementFromPoint(x, y);
	return el?.closest("[data-drop]") ?? null;
}

let insertLineEl: HTMLDivElement | null = null;

function showInsertLine(target: HTMLElement, above: boolean): void {
	if (!insertLineEl) {
		insertLineEl = document.createElement("div");
		insertLineEl.style.cssText =
			"position:absolute;left:8px;right:8px;height:2px;background:var(--accent);border-radius:1px;z-index:100;pointer-events:none;";
		document.body.appendChild(insertLineEl);
	}
	const rect = target.getBoundingClientRect();
	insertLineEl.style.top = `${above ? rect.top - 1 : rect.bottom - 1}px`;
	insertLineEl.style.left = `${rect.left}px`;
	insertLineEl.style.right = `${document.documentElement.clientWidth - rect.right}px`;
	insertLineEl.style.width = "";
}

function removeInsertLine(): void {
	insertLineEl?.remove();
	insertLineEl = null;
}

function findDragSource(el: Element | null): Element | null {
	return el?.closest("[data-drag]") ?? null;
}

/**
 * Read a required attribute from a drag/drop element. Throws when missing —
 * by contract these attributes are always set on `[data-drag]` / `[data-drop]`
 * elements, so an absent attribute is a programmer error worth surfacing.
 */
function requiredAttr(el: Element, name: string): string {
	const v = el.getAttribute(name);
	if (v === null) {
		throw new Error(`drag/drop element missing required attribute: ${name}`);
	}
	return v;
}

function requiredIntAttr(el: Element, name: string): number {
	return Number.parseInt(requiredAttr(el, name), 10);
}

export function useDragDrop(handlers: DragDropHandlers): { isDragging: boolean } {
	const startPos = useRef<{ x: number; y: number } | null>(null);
	const isDraggingRef = useRef(false);
	const [isDragging, setIsDragging] = useState(false);
	const ghostRef = useRef<HTMLDivElement | null>(null);
	const labelRef = useRef("");
	const lastTarget = useRef<Element | null>(null);
	const handlersRef = useRef(handlers);
	handlersRef.current = handlers;

	useEffect(() => {
		// No pointerdown listener — clicks are completely unaffected.
		// Drag detection starts in pointermove when button is held.

		function fullCleanup() {
			lastTarget.current?.classList.remove("drag-over");
			lastTarget.current = null;
			removeInsertLine();
			ghostRef.current?.remove();
			ghostRef.current = null;
			isDraggingRef.current = false;
			startPos.current = null;
			setIsDragging(false);
			document.body.style.userSelect = "";
			document.body.style.webkitUserSelect = "";
			document.body.classList.remove("dragging");
			clearDragPayload();
		}

		function onPointerMove(e: PointerEvent) {
			// Only track when primary button is held
			if (!(e.buttons & 1)) {
				if (startPos.current || isDraggingRef.current) {
					// pointerup was missed (released off-window, popup stole event) —
					// run the same cleanup the drop path uses to avoid stuck ghost/class state.
					fullCleanup();
				}
				return;
			}

			// Suppress drag detection while the user is resizing the sidebar splitter,
			// otherwise pointermove events over session rows pick up a drag source.
			if (document.body.classList.contains("resizing-sidebar")) {
				return;
			}

			// First move with button held — try to identify a drag source
			if (!startPos.current) {
				const source = findDragSource(e.target as Element);
				if (!source) {
					return;
				}

				const dragType = requiredAttr(source, "data-drag");
				labelRef.current = source.getAttribute("data-drag-label") ?? "";

				if (dragType === "session") {
					setDragPayload({
						type: "session",
						sessionId: requiredAttr(source, "data-drag-id"),
					});
				} else if (dragType === "pane") {
					setDragPayload({
						type: "pane",
						paneIdx: requiredIntAttr(source, "data-drag-idx"),
					});
				} else if (dragType === "group") {
					setDragPayload({
						type: "group",
						groupId: requiredAttr(source, "data-drag-id"),
					});
				} else {
					return;
				}

				startPos.current = { x: e.clientX, y: e.clientY };
				return;
			}

			// Threshold check
			if (!isDraggingRef.current) {
				const dx = e.clientX - startPos.current.x;
				const dy = e.clientY - startPos.current.y;
				if (Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) {
					return;
				}
				isDraggingRef.current = true;
				setIsDragging(true);
				document.body.style.userSelect = "none";
				document.body.style.webkitUserSelect = "none";
				document.body.classList.add("dragging");
				const ghost = document.createElement("div");
				ghost.className = "drag-ghost";
				ghost.textContent = labelRef.current;
				document.body.appendChild(ghost);
				ghostRef.current = ghost;
			}

			if (ghostRef.current) {
				ghostRef.current.style.left = `${e.clientX + 12}px`;
				ghostRef.current.style.top = `${e.clientY + 12}px`;
			}

			const target = findDropTarget(e.clientX, e.clientY);
			if (target !== lastTarget.current) {
				lastTarget.current?.classList.remove("drag-over");
				removeInsertLine();
				target?.classList.add("drag-over");
				lastTarget.current = target ?? null;
			}
			// Show insertion line for group reordering
			const payload = getDragPayload();
			if (payload?.type === "group" && target?.getAttribute("data-drop") === "group-header") {
				const rect = target.getBoundingClientRect();
				const above = e.clientY < rect.top + rect.height / 2;
				showInsertLine(target as HTMLElement, above);
			} else {
				removeInsertLine();
			}
		}

		function onPointerUp(e: PointerEvent) {
			if (!startPos.current) {
				return;
			}

			if (!isDraggingRef.current) {
				startPos.current = null;
				clearDragPayload();
				return;
			}

			// Full cleanup for actual drags
			lastTarget.current?.classList.remove("drag-over");
			lastTarget.current = null;
			removeInsertLine();
			ghostRef.current?.remove();
			ghostRef.current = null;
			isDraggingRef.current = false;
			startPos.current = null;
			setIsDragging(false);
			document.body.style.userSelect = "";
			document.body.style.webkitUserSelect = "";
			document.body.classList.remove("dragging");

			const payload = getDragPayload();
			clearDragPayload();
			if (!payload) {
				return;
			}

			const target = findDropTarget(e.clientX, e.clientY);
			if (!target) {
				return;
			}

			const dropType = target.getAttribute("data-drop");
			const handlers = handlersRef.current;

			if (dropType === "group-slot" && payload.type === "session") {
				const groupId = requiredAttr(target, "data-group-id");
				const slotIdx = requiredIntAttr(target, "data-slot-idx");
				handlers.onDropToGroupSlot(groupId, slotIdx, payload.sessionId);
				handlers.onActivateGroupAtSlot(groupId, slotIdx);
			} else if (dropType === "group-header" && payload.type === "session") {
				const groupId = requiredAttr(target, "data-group-id");
				handlers.onAddToGroup(groupId, payload.sessionId);
				handlers.onActivateGroupAtSlot(groupId, 0);
			} else if (dropType === "new-group" && payload.type === "session") {
				handlers.onCreateGroupWithSession(payload.sessionId);
			} else if (dropType === "ungroup" && payload.type === "session") {
				handlers.onRemoveFromGroup(payload.sessionId);
			} else if (dropType === "session" && payload.type === "session") {
				const targetSessionId = requiredAttr(target, "data-session-id");
				if (targetSessionId !== payload.sessionId) {
					handlers.onCreateGroupFromSessions(payload.sessionId, targetSessionId);
				}
			} else if (dropType === "grid-slot" && payload.type === "session") {
				handlers.onDropToGridSlot(requiredIntAttr(target, "data-grid-idx"), payload.sessionId);
			} else if (dropType === "grid-slot" && payload.type === "pane") {
				const gridIdx = requiredIntAttr(target, "data-grid-idx");
				if (gridIdx !== payload.paneIdx) {
					handlers.onSwapGridSlots(payload.paneIdx, gridIdx);
				}
			} else if (dropType === "group-header" && payload.type === "group") {
				const targetGroupId = requiredAttr(target, "data-group-id");
				if (targetGroupId !== payload.groupId) {
					const rect = target.getBoundingClientRect();
					const above = e.clientY < rect.top + rect.height / 2;
					handlers.onReorderGroup(payload.groupId, targetGroupId, above);
				}
			}
		}

		document.addEventListener("pointermove", onPointerMove);
		document.addEventListener("pointerup", onPointerUp);
		return () => {
			document.removeEventListener("pointermove", onPointerMove);
			document.removeEventListener("pointerup", onPointerUp);
		};
	}, []);

	return { isDragging };
}
