import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Profile } from "../../../types";
import { ProfilesSection } from "./ProfilesSection";

const sample: Profile[] = [
	{ id: "p1", name: "Work", path: "/Users/me/work", hidden: false },
	{ id: "p2", name: "Personal", path: "/Users/me/personal", hidden: false },
	{ id: "p3", name: "Old", path: "/Users/me/old", hidden: true },
];

describe("ProfilesSection", () => {
	test("renders heading, visible profiles, and hidden divider", () => {
		render(
			<ProfilesSection profiles={sample} onSaveProfiles={() => {}} onRefreshProfiles={() => {}} />,
		);
		expect(screen.getByText("PROFILES")).toBeDefined();
		const inputs = screen.getAllByLabelText("Profile name") as HTMLInputElement[];
		expect(inputs.map((i) => i.value)).toEqual(["Work", "Personal", "Old"]);
		expect(screen.getByText("HIDDEN")).toBeDefined();
	});

	test("does not render HIDDEN divider when all visible", () => {
		render(
			<ProfilesSection
				profiles={sample.filter((p) => !p.hidden)}
				onSaveProfiles={() => {}}
				onRefreshProfiles={() => {}}
			/>,
		);
		expect(screen.queryByText("HIDDEN")).toBeNull();
	});

	test("editing a name calls onSaveProfiles with updated entry", () => {
		const onSave = vi.fn();
		render(
			<ProfilesSection profiles={sample} onSaveProfiles={onSave} onRefreshProfiles={() => {}} />,
		);
		const inputs = screen.getAllByLabelText("Profile name") as HTMLInputElement[];
		fireEvent.change(inputs[0], { target: { value: "Workspace" } });
		expect(onSave).toHaveBeenCalled();
		const updated = onSave.mock.calls[0][0] as Profile[];
		expect(updated[0].name).toBe("Workspace");
		expect(updated[1].name).toBe("Personal");
	});

	test("hide button toggles hidden flag (visible -> hidden)", () => {
		const onSave = vi.fn();
		render(
			<ProfilesSection profiles={sample} onSaveProfiles={onSave} onRefreshProfiles={() => {}} />,
		);
		const buttons = screen.getAllByRole("button", { name: "Hide profile" });
		fireEvent.click(buttons[0]);
		const updated = onSave.mock.calls[0][0] as Profile[];
		expect(updated[0].hidden).toBe(true);
	});

	test("show button toggles hidden flag (hidden -> visible)", () => {
		const onSave = vi.fn();
		render(
			<ProfilesSection profiles={sample} onSaveProfiles={onSave} onRefreshProfiles={() => {}} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "Show profile" }));
		const updated = onSave.mock.calls[0][0] as Profile[];
		expect(updated.find((p) => p.id === "p3")?.hidden).toBe(false);
	});

	test("rescan button fires onRefreshProfiles", () => {
		const onRefresh = vi.fn();
		render(
			<ProfilesSection profiles={sample} onSaveProfiles={() => {}} onRefreshProfiles={onRefresh} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "Rescan directories" }));
		expect(onRefresh).toHaveBeenCalledTimes(1);
	});

	test("renders empty list cleanly", () => {
		render(
			<ProfilesSection profiles={[]} onSaveProfiles={() => {}} onRefreshProfiles={() => {}} />,
		);
		expect(screen.queryByLabelText("Profile name")).toBeNull();
		expect(screen.queryByText("HIDDEN")).toBeNull();
		expect(screen.getByRole("button", { name: "Rescan directories" })).toBeDefined();
	});

	test("hide toggle exposes aria-pressed reflecting hidden state", () => {
		render(
			<ProfilesSection
				profiles={[
					{ id: "v", name: "Vis", path: "/v", hidden: false },
					{ id: "h", name: "Hid", path: "/h", hidden: true },
				]}
				onSaveProfiles={() => {}}
				onRefreshProfiles={() => {}}
			/>,
		);
		expect(screen.getByRole("button", { name: "Hide profile" }).getAttribute("aria-pressed")).toBe(
			"false",
		);
		expect(screen.getByRole("button", { name: "Show profile" }).getAttribute("aria-pressed")).toBe(
			"true",
		);
	});
});
