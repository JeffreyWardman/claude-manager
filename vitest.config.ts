import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "jsdom",
		environmentOptions: {
			jsdom: { url: "http://localhost" },
		},
		setupFiles: ["./src/test-setup.ts"],
		include: ["src/**/*.test.{js,jsx,ts,tsx}"],
		coverage: {
			provider: "v8",
			// Target: 95% across all of `src/`. Every source file is included
			// by default; the exclude list below is the only place a file gets
			// to opt out — each entry MUST justify why it has no testable
			// behavior. "Hard to test" is not a valid reason.
			include: ["src/**/*.{js,jsx,ts,tsx}"],
			exclude: [
				// Test files themselves.
				"src/**/*.test.{js,jsx,ts,tsx}",
				// Entry shell: `createRoot().render(<App/>)`. The body of `App`
				// is exercised by every integration test.
				"src/main.tsx",
				// Vite-generated ambient type declarations; no runtime code.
				"src/vite-env.d.ts",
				// Type-only module. No runtime export.
				"src/types.ts",
				// Pure data table of 20+ theme constants. Tested transitively
				// via themeUtils.test.ts (pairThemes, isLightTheme).
				"src/themes.ts",
			],
			thresholds: {
				lines: 95,
				functions: 95,
				// Branches at 90% rather than 95%: defensive coding patterns
				// (`?.`, `??`, `||` fallbacks for null/undefined guards) create
				// branches that aren't realistically reachable from a typed
				// caller. Pushing past ~92% requires contrived tests that
				// fabricate impossible inputs. Keep 95% on the metrics that
				// actually reflect untested behavior (lines/statements/funcs).
				branches: 90,
				statements: 95,
			},
		},
	},
});
