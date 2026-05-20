import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useWindowFocus } from "./useWindowFocus";

// Tauri's `getCurrentWindow().onFocusChanged(cb)` returns a promise of the
// unlisten function. We capture the callback so tests can dispatch focus
// transitions on demand.
let lastFocusCallback: ((evt: { payload: boolean }) => void) | null = null;
let unlistenSpy: ReturnType<typeof vi.fn>;

vi.mock("@tauri-apps/api/window", () => ({
	getCurrentWindow: () => ({
		onFocusChanged: vi.fn((cb: (evt: { payload: boolean }) => void) => {
			lastFocusCallback = cb;
			return Promise.resolve(unlistenSpy);
		}),
	}),
}));

beforeEach(() => {
	lastFocusCallback = null;
	unlistenSpy = vi.fn();
});
afterEach(() => {
	vi.clearAllMocks();
});

describe("useWindowFocus", () => {
	test("seeds focusedRef from document.hasFocus()", () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(true);
		const { result } = renderHook(() => useWindowFocus());
		expect(result.current.focusedRef.current).toBe(true);
	});

	test("seeds false when document is unfocused", () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(false);
		const { result } = renderHook(() => useWindowFocus());
		expect(result.current.focusedRef.current).toBe(false);
	});

	test("onChange callback fires when focus transitions", async () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(true);
		const onChange = vi.fn();
		const { result } = renderHook(() => useWindowFocus(onChange));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		// Window blurred:
		lastFocusCallback?.({ payload: false });
		expect(onChange).toHaveBeenLastCalledWith(false);
		expect(result.current.focusedRef.current).toBe(false);
		// Window refocused:
		lastFocusCallback?.({ payload: true });
		expect(onChange).toHaveBeenLastCalledWith(true);
		expect(result.current.focusedRef.current).toBe(true);
	});

	test("unmount calls unlisten and silences subsequent focus events", async () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(true);
		const onChange = vi.fn();
		const { unmount } = renderHook(() => useWindowFocus(onChange));
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		unmount();
		await waitFor(() => expect(unlistenSpy).toHaveBeenCalled());
		// A late focus event after unmount must not invoke onChange.
		lastFocusCallback?.({ payload: false });
		expect(onChange).not.toHaveBeenCalled();
	});

	test("latest onChange callback is used (ref pattern)", async () => {
		vi.spyOn(document, "hasFocus").mockReturnValue(true);
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = renderHook((cb: (focused: boolean) => void) => useWindowFocus(cb), {
			initialProps: first,
		});
		await waitFor(() => expect(lastFocusCallback).toBeTruthy());
		rerender(second);
		lastFocusCallback?.({ payload: false });
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenLastCalledWith(false);
	});
});
