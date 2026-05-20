import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Vitest doesn't enable React Testing Library's auto-cleanup by default; without
// this every `render()` from a prior test leaks into the next, breaking
// `getByRole`-style queries that expect a clean DOM.
afterEach(() => {
	cleanup();
});

// jsdom does not provide ResizeObserver, which `cmdk` (CommandPalette) and
// `xterm.js` rely on. A no-op stub is sufficient for unit tests that don't
// assert layout behavior.
if (typeof globalThis.ResizeObserver === "undefined") {
	globalThis.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as unknown as typeof ResizeObserver;
}

// jsdom is missing matchMedia (used by some libs for prefers-reduced-motion).
if (typeof globalThis.matchMedia === "undefined") {
	globalThis.matchMedia = (query: string) =>
		({
			matches: false,
			media: query,
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		}) as unknown as MediaQueryList;
}
