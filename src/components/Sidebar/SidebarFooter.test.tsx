import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Profile } from "../../types";
import { SidebarFooter } from "./SidebarFooter";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn().mockResolvedValue(undefined),
}));

function makeProfile(id: string, name: string): Profile {
	return { id, name, path: `/p/${id}`, hidden: false };
}

interface Overrides {
	profiles?: Profile[];
	activeProfile?: Profile | null;
	onOpenPalette?: () => void;
	onOpenSettings?: () => void;
	onSwitchProfile?: (id: string) => void;
	profileDropdownOpen?: boolean;
	setProfileDropdownOpen?: React.Dispatch<React.SetStateAction<boolean>>;
}

function renderFooter(o: Overrides = {}) {
	const props = {
		profiles: o.profiles ?? [],
		activeProfile: o.activeProfile ?? null,
		onOpenPalette: o.onOpenPalette ?? vi.fn(),
		onOpenSettings: o.onOpenSettings ?? vi.fn(),
		onSwitchProfile: o.onSwitchProfile ?? vi.fn(),
		profileDropdownOpen: o.profileDropdownOpen ?? false,
		setProfileDropdownOpen: o.setProfileDropdownOpen ?? vi.fn(),
	};
	render(<SidebarFooter {...props} />);
	return props;
}

describe("SidebarFooter", () => {
	test("renders command palette hint ⌘K and fires onOpenPalette on click", () => {
		const onOpenPalette = vi.fn();
		renderFooter({ onOpenPalette });
		const btn = screen.getByRole("button", { name: "Command palette" });
		expect(btn.textContent).toContain("⌘K");
		fireEvent.click(btn);
		expect(onOpenPalette).toHaveBeenCalledTimes(1);
	});

	test("renders settings (?) button and fires onOpenSettings", () => {
		const onOpenSettings = vi.fn();
		renderFooter({ onOpenSettings });
		const btn = screen.getByRole("button", { name: "Settings" });
		expect(btn.textContent).toContain("?");
		fireEvent.click(btn);
		expect(onOpenSettings).toHaveBeenCalledTimes(1);
	});

	test("does not render profile dropdown when only one profile", () => {
		renderFooter({
			profiles: [makeProfile("a", "Solo")],
			activeProfile: makeProfile("a", "Solo"),
		});
		expect(screen.queryByRole("button", { name: /Profile:/ })).toBeNull();
	});

	test("does not render profile when activeProfile is null", () => {
		renderFooter({
			profiles: [makeProfile("a", "A"), makeProfile("b", "B")],
			activeProfile: null,
		});
		expect(screen.queryByRole("button", { name: /Profile:/ })).toBeNull();
	});

	test("renders active profile name with chevron when multiple profiles exist", () => {
		const active = makeProfile("a", "Default");
		renderFooter({
			profiles: [active, makeProfile("b", "Work")],
			activeProfile: active,
		});
		const btn = screen.getByRole("button", { name: "Profile: Default" });
		expect(btn.textContent).toContain("Default");
	});

	test("clicking profile button toggles dropdown via setProfileDropdownOpen", () => {
		const setOpen = vi.fn();
		const active = makeProfile("a", "A");
		renderFooter({
			profiles: [active, makeProfile("b", "B")],
			activeProfile: active,
			setProfileDropdownOpen: setOpen,
		});
		const btn = screen.getByRole("button", { name: "Profile: A" });
		fireEvent.click(btn);
		expect(setOpen).toHaveBeenCalledTimes(1);
		// updater function called with previous value, should toggle
		const updater = setOpen.mock.calls[0]?.[0];
		expect(typeof updater).toBe("function");
		expect(updater(false)).toBe(true);
		expect(updater(true)).toBe(false);
	});

	test("dropdown open renders one menu item per profile", () => {
		const active = makeProfile("a", "A");
		renderFooter({
			profiles: [active, makeProfile("b", "B"), makeProfile("c", "C")],
			activeProfile: active,
			profileDropdownOpen: true,
		});
		const menu = screen.getByRole("menu");
		expect(menu).toBeTruthy();
		expect(screen.getByRole("menuitem", { name: "A" })).toBeTruthy();
		expect(screen.getByRole("menuitem", { name: "B" })).toBeTruthy();
		expect(screen.getByRole("menuitem", { name: "C" })).toBeTruthy();
	});

	test("active profile item exposes aria-current='true'; inactive items have no aria-current", () => {
		const active = makeProfile("a", "A");
		renderFooter({
			profiles: [active, makeProfile("b", "B")],
			activeProfile: active,
			profileDropdownOpen: true,
		});
		expect(screen.getByRole("menuitem", { name: "A" }).getAttribute("aria-current")).toBe("true");
		expect(screen.getByRole("menuitem", { name: "B" }).getAttribute("aria-current")).toBeNull();
	});

	test("selecting a profile fires onSwitchProfile and closes the dropdown", () => {
		const onSwitchProfile = vi.fn();
		const setOpen = vi.fn();
		const active = makeProfile("a", "A");
		renderFooter({
			profiles: [active, makeProfile("b", "B")],
			activeProfile: active,
			onSwitchProfile,
			profileDropdownOpen: true,
			setProfileDropdownOpen: setOpen,
		});
		fireEvent.click(screen.getByRole("menuitem", { name: "B" }));
		expect(onSwitchProfile).toHaveBeenCalledWith("b");
		expect(setOpen).toHaveBeenCalledWith(false);
	});

	test("active profile menu item rendered with weight 500", () => {
		const active = makeProfile("a", "A");
		renderFooter({
			profiles: [active, makeProfile("b", "B")],
			activeProfile: active,
			profileDropdownOpen: true,
		});
		const item = screen.getByRole("menuitem", { name: "A" }) as HTMLButtonElement;
		expect(item.style.fontWeight).toBe("500");
	});

	test("non-active profile menu item rendered with weight 400", () => {
		const active = makeProfile("a", "A");
		renderFooter({
			profiles: [active, makeProfile("b", "B")],
			activeProfile: active,
			profileDropdownOpen: true,
		});
		const item = screen.getByRole("menuitem", { name: "B" }) as HTMLButtonElement;
		expect(item.style.fontWeight).toBe("400");
	});

	test("aria-expanded reflects dropdown state", () => {
		const active = makeProfile("a", "A");
		const { rerender } = render(
			<SidebarFooter
				profiles={[active, makeProfile("b", "B")]}
				activeProfile={active}
				onOpenPalette={vi.fn()}
				onOpenSettings={vi.fn()}
				onSwitchProfile={vi.fn()}
				profileDropdownOpen={false}
				setProfileDropdownOpen={vi.fn()}
			/>,
		);
		expect(screen.getByRole("button", { name: "Profile: A" }).getAttribute("aria-expanded")).toBe(
			"false",
		);
		rerender(
			<SidebarFooter
				profiles={[active, makeProfile("b", "B")]}
				activeProfile={active}
				onOpenPalette={vi.fn()}
				onOpenSettings={vi.fn()}
				onSwitchProfile={vi.fn()}
				profileDropdownOpen={true}
				setProfileDropdownOpen={vi.fn()}
			/>,
		);
		expect(screen.getByRole("button", { name: "Profile: A" }).getAttribute("aria-expanded")).toBe(
			"true",
		);
	});
});
