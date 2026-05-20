import { act, renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { useDraftField } from "./useDraftField";

describe("useDraftField", () => {
	test("initial draft is the stringified value", () => {
		const { result } = renderHook(() => useDraftField(42));
		expect(result.current.draft).toBe("42");
	});

	test("setDraft updates the draft without touching upstream", () => {
		const { result } = renderHook(() => useDraftField(10));
		act(() => result.current.setDraft("abc"));
		expect(result.current.draft).toBe("abc");
	});

	test("upstream value change resyncs the draft", () => {
		const { result, rerender } = renderHook(({ v }: { v: number }) => useDraftField(v), {
			initialProps: { v: 1 },
		});
		act(() => result.current.setDraft("dirty"));
		expect(result.current.draft).toBe("dirty");
		rerender({ v: 99 });
		expect(result.current.draft).toBe("99");
	});

	test("revert restores draft from current upstream value", () => {
		const { result } = renderHook(() => useDraftField(7));
		act(() => result.current.setDraft("typed"));
		expect(result.current.draft).toBe("typed");
		act(() => result.current.revert());
		expect(result.current.draft).toBe("7");
	});

	test("same-value rerender does not disturb a dirty draft", () => {
		const { result, rerender } = renderHook(({ v }: { v: number }) => useDraftField(v), {
			initialProps: { v: 3 },
		});
		act(() => result.current.setDraft("custom"));
		rerender({ v: 3 });
		expect(result.current.draft).toBe("custom");
	});
});
