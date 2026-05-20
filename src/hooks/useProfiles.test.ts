import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Profile } from "../types";
import { useProfiles } from "./useProfiles";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

function makeProfile(overrides: Partial<Profile> = {}): Profile {
	return {
		id: "p1",
		name: "Profile 1",
		path: "/Users/x/.claude",
		hidden: false,
		...overrides,
	};
}

beforeEach(() => {
	invokeMock.mockReset();
});

afterEach(() => {
	vi.clearAllMocks();
});

describe("useProfiles", () => {
	test("performs initial refresh and exposes profiles", async () => {
		const profiles = [makeProfile({ id: "a" }), makeProfile({ id: "b" })];
		invokeMock.mockResolvedValueOnce(profiles);
		const { result } = renderHook(() => useProfiles());
		await act(async () => {
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledWith("discover_profiles");
		expect(result.current.profiles).toEqual(profiles);
	});

	test("visibleProfiles excludes hidden entries", async () => {
		const profiles = [
			makeProfile({ id: "a", hidden: false }),
			makeProfile({ id: "b", hidden: true }),
			makeProfile({ id: "c", hidden: false }),
		];
		invokeMock.mockResolvedValueOnce(profiles);
		const { result } = renderHook(() => useProfiles());
		await act(async () => {
			await flush();
		});
		expect(result.current.visibleProfiles.map((p) => p.id)).toEqual(["a", "c"]);
	});

	test("refresh() re-invokes discover_profiles and updates state", async () => {
		invokeMock.mockResolvedValueOnce([makeProfile({ id: "a" })]);
		const { result } = renderHook(() => useProfiles());
		await act(async () => {
			await flush();
		});
		expect(result.current.profiles.map((p) => p.id)).toEqual(["a"]);

		invokeMock.mockResolvedValueOnce([makeProfile({ id: "a" }), makeProfile({ id: "b" })]);
		await act(async () => {
			await result.current.refresh();
		});
		expect(invokeMock).toHaveBeenCalledTimes(2);
		expect(result.current.profiles.map((p) => p.id)).toEqual(["a", "b"]);
	});

	test("refresh() logs error on rejection without throwing", async () => {
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		invokeMock.mockRejectedValueOnce(new Error("boom"));
		const { result } = renderHook(() => useProfiles());
		await act(async () => {
			await flush();
		});
		expect(consoleSpy).toHaveBeenCalled();
		expect(result.current.profiles).toEqual([]);
		consoleSpy.mockRestore();
	});

	test("saveProfiles updates state and invokes save_profile_config with new list", async () => {
		invokeMock.mockResolvedValueOnce([makeProfile({ id: "a" })]);
		const { result } = renderHook(() => useProfiles());
		await act(async () => {
			await flush();
		});

		const next = [makeProfile({ id: "a", hidden: true }), makeProfile({ id: "z" })];
		invokeMock.mockResolvedValueOnce(undefined);
		await act(async () => {
			await result.current.saveProfiles(next);
		});

		expect(invokeMock).toHaveBeenCalledWith("save_profile_config", { profiles: next });
		expect(result.current.profiles).toEqual(next);
		expect(result.current.visibleProfiles.map((p) => p.id)).toEqual(["z"]);
	});

	test("saveProfiles propagates invoke rejection", async () => {
		invokeMock.mockResolvedValueOnce([]);
		const { result } = renderHook(() => useProfiles());
		await act(async () => {
			await flush();
		});

		invokeMock.mockRejectedValueOnce(new Error("save failed"));
		await expect(result.current.saveProfiles([makeProfile()])).rejects.toThrow("save failed");
	});
});
