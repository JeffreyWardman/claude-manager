import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Profile } from "../types";
import { useProfiles } from "./useProfiles";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

function makeProfile(over: Partial<Profile> = {}): Profile {
	return {
		id: "default",
		name: "Default",
		config_dir: "/p",
		hidden: false,
		...over,
	};
}

beforeEach(() => {
	invokeMock.mockReset();
});

describe("useProfiles", () => {
	test("initial state is empty", () => {
		invokeMock.mockResolvedValue([]);
		const { result } = renderHook(() => useProfiles());
		expect(result.current.profiles).toEqual([]);
		expect(result.current.visibleProfiles).toEqual([]);
	});

	test("refresh populates profiles on mount", async () => {
		const data = [makeProfile()];
		invokeMock.mockResolvedValue(data);
		const { result } = renderHook(() => useProfiles());
		await waitFor(() => expect(result.current.profiles.length).toBe(1));
		expect(invokeMock).toHaveBeenCalledWith("discover_profiles");
	});

	test("visibleProfiles filters out hidden profiles", async () => {
		invokeMock.mockResolvedValue([
			makeProfile({ id: "a" }),
			makeProfile({ id: "b", hidden: true }),
			makeProfile({ id: "c" }),
		]);
		const { result } = renderHook(() => useProfiles());
		await waitFor(() => expect(result.current.profiles.length).toBe(3));
		expect(result.current.visibleProfiles.map((p) => p.id)).toEqual(["a", "c"]);
	});

	test("refresh swallows errors and logs to console", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		invokeMock.mockRejectedValue(new Error("boom"));
		const { result } = renderHook(() => useProfiles());
		await waitFor(() => expect(spy).toHaveBeenCalled());
		expect(result.current.profiles).toEqual([]);
		spy.mockRestore();
	});

	test("saveProfiles updates state then invokes save_profile_config", async () => {
		invokeMock.mockResolvedValue([]);
		const { result } = renderHook(() => useProfiles());
		await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));
		const newProfiles = [makeProfile({ id: "x" })];
		await act(async () => {
			await result.current.saveProfiles(newProfiles);
		});
		expect(result.current.profiles).toEqual(newProfiles);
		expect(invokeMock).toHaveBeenCalledWith("save_profile_config", { profiles: newProfiles });
	});

	test("manual refresh() triggers another invoke", async () => {
		invokeMock.mockResolvedValue([]);
		const { result } = renderHook(() => useProfiles());
		await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));
		await act(async () => {
			await result.current.refresh();
		});
		expect(invokeMock).toHaveBeenCalledTimes(2);
	});
});
