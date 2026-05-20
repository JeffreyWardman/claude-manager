import { afterEach, describe, expect, test } from "vitest";
import { clearDragPayload, getDragPayload, setDragPayload } from "./dragState";

afterEach(() => {
	clearDragPayload();
});

describe("dragState", () => {
	test("getDragPayload returns null initially", () => {
		expect(getDragPayload()).toBeNull();
	});

	test("setDragPayload stores a session payload", () => {
		setDragPayload({ type: "session", sessionId: "s1" });
		expect(getDragPayload()).toEqual({ type: "session", sessionId: "s1" });
	});

	test("setDragPayload stores a pane payload", () => {
		setDragPayload({ type: "pane", paneIdx: 2 });
		expect(getDragPayload()).toEqual({ type: "pane", paneIdx: 2 });
	});

	test("setDragPayload stores a group payload", () => {
		setDragPayload({ type: "group", groupId: "g1" });
		expect(getDragPayload()).toEqual({ type: "group", groupId: "g1" });
	});

	test("setDragPayload overwrites the previous value", () => {
		setDragPayload({ type: "session", sessionId: "a" });
		setDragPayload({ type: "session", sessionId: "b" });
		expect(getDragPayload()).toEqual({ type: "session", sessionId: "b" });
	});

	test("clearDragPayload resets to null", () => {
		setDragPayload({ type: "session", sessionId: "s1" });
		clearDragPayload();
		expect(getDragPayload()).toBeNull();
	});

	test("setDragPayload(null) is equivalent to clear", () => {
		setDragPayload({ type: "session", sessionId: "s1" });
		setDragPayload(null);
		expect(getDragPayload()).toBeNull();
	});
});
