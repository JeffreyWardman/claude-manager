import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SidebarHeader } from "./SidebarHeader";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn().mockResolvedValue(undefined),
}));

const storage = new Map<string, string>();
beforeEach(() => {
	storage.clear();
	Object.defineProperty(window, "localStorage", {
		configurable: true,
		value: {
			getItem: (k: string) => (storage.has(k) ? (storage.get(k) as string) : null),
			setItem: (k: string, v: string) => storage.set(k, String(v)),
			removeItem: (k: string) => storage.delete(k),
			clear: () => storage.clear(),
			key: () => null,
			length: 0,
		},
	});
});
afterEach(() => {
	vi.clearAllMocks();
});

interface Overrides {
	windowNumber?: number;
	statusFilter?: "all" | "active" | "offline";
	setStatusFilter?: (next: "all" | "active" | "offline") => void;
	sortMode?: "date" | "alpha" | "active";
	setSortMode?: (m: "date" | "alpha" | "active") => void;
	groupMode?: "status" | "location";
	setGroupMode?: (m: "status" | "location") => void;
	focusActiveGroup?: boolean;
	setFocusActiveGroup?: React.Dispatch<React.SetStateAction<boolean>>;
	filterDropdownOpen?: boolean;
	setFilterDropdownOpen?: React.Dispatch<React.SetStateAction<boolean>>;
	onOpenNewSession?: () => void;
}

function renderHeader(o: Overrides = {}) {
	const props = {
		windowNumber: o.windowNumber ?? 1,
		statusFilter: o.statusFilter ?? ("all" as const),
		setStatusFilter: o.setStatusFilter ?? vi.fn(),
		sortMode: o.sortMode ?? ("date" as const),
		setSortMode: o.setSortMode ?? vi.fn(),
		groupMode: o.groupMode ?? ("status" as const),
		setGroupMode: o.setGroupMode ?? vi.fn(),
		focusActiveGroup: o.focusActiveGroup ?? false,
		setFocusActiveGroup: o.setFocusActiveGroup ?? vi.fn(),
		filterDropdownOpen: o.filterDropdownOpen ?? false,
		setFilterDropdownOpen: o.setFilterDropdownOpen ?? vi.fn(),
		onOpenNewSession: o.onOpenNewSession ?? vi.fn(),
	};
	render(<SidebarHeader {...props} />);
	return props;
}

describe("SidebarHeader - logo and window number", () => {
	test("renders Claude / Manager title", () => {
		renderHeader();
		expect(screen.getByText("Claude")).toBeTruthy();
		expect(screen.getByText("Manager")).toBeTruthy();
	});

	test("does not show window number when windowNumber=1", () => {
		renderHeader({ windowNumber: 1 });
		expect(screen.queryByText("(2)")).toBeNull();
	});

	test("shows window number when windowNumber>1", () => {
		renderHeader({ windowNumber: 3 });
		expect(screen.getByText("(3)")).toBeTruthy();
	});
});

describe("SidebarHeader - status filter cycling", () => {
	test("status=all shows 'ALL'", () => {
		renderHeader({ statusFilter: "all" });
		expect(screen.getByRole("button", { name: /Filter: all/ }).textContent).toBe("ALL");
	});

	test("status=active shows 'ACTIVE'", () => {
		renderHeader({ statusFilter: "active" });
		expect(screen.getByRole("button", { name: /Filter: active/ }).textContent).toBe("ACTIVE");
	});

	test("status=offline shows 'OFF'", () => {
		renderHeader({ statusFilter: "offline" });
		expect(screen.getByRole("button", { name: /Filter: offline/ }).textContent).toBe("OFF");
	});

	test("clicking from 'all' cycles to 'active' and writes to storage", () => {
		const setStatusFilter = vi.fn();
		renderHeader({ statusFilter: "all", setStatusFilter });
		fireEvent.click(screen.getByRole("button", { name: /Filter: all/ }));
		expect(setStatusFilter).toHaveBeenCalledWith("active");
		expect(storage.get("sidebar-status-filter")).toBe("active");
	});

	test("clicking from 'active' cycles to 'offline'", () => {
		const setStatusFilter = vi.fn();
		renderHeader({ statusFilter: "active", setStatusFilter });
		fireEvent.click(screen.getByRole("button", { name: /Filter: active/ }));
		expect(setStatusFilter).toHaveBeenCalledWith("offline");
		expect(storage.get("sidebar-status-filter")).toBe("offline");
	});

	test("clicking from 'offline' cycles to 'all'", () => {
		const setStatusFilter = vi.fn();
		renderHeader({ statusFilter: "offline", setStatusFilter });
		fireEvent.click(screen.getByRole("button", { name: /Filter: offline/ }));
		expect(setStatusFilter).toHaveBeenCalledWith("all");
		expect(storage.get("sidebar-status-filter")).toBe("all");
	});
});

describe("SidebarHeader - sort/group dropdown", () => {
	test("clicking dropdown trigger toggles filterDropdownOpen", () => {
		const setOpen = vi.fn();
		renderHeader({ setFilterDropdownOpen: setOpen });
		fireEvent.click(screen.getByRole("button", { name: "Sort and group options" }));
		expect(setOpen).toHaveBeenCalledTimes(1);
	});

	test("aria-expanded reflects filterDropdownOpen", () => {
		renderHeader({ filterDropdownOpen: true });
		expect(
			screen.getByRole("button", { name: "Sort and group options" }).getAttribute("aria-expanded"),
		).toBe("true");
	});

	test("dropdown shows SORT and GROUP BY sections when open", () => {
		renderHeader({ filterDropdownOpen: true });
		expect(screen.getByText("SORT")).toBeTruthy();
		expect(screen.getByText("GROUP BY")).toBeTruthy();
		expect(screen.getByText("Newest first")).toBeTruthy();
		expect(screen.getByText("Alphabetical")).toBeTruthy();
		expect(screen.getByText("Status")).toBeTruthy();
		expect(screen.getByText("Location")).toBeTruthy();
		expect(screen.getByText("Hide unselected groups")).toBeTruthy();
	});

	test("selecting a sort mode fires setSortMode and persists to storage", () => {
		const setSortMode = vi.fn();
		renderHeader({ filterDropdownOpen: true, setSortMode });
		fireEvent.click(screen.getByText("Alphabetical"));
		expect(setSortMode).toHaveBeenCalledWith("alpha");
		expect(storage.get("sidebar-sort-mode")).toBe("alpha");
	});

	test("selecting a group mode fires setGroupMode and persists to storage", () => {
		const setGroupMode = vi.fn();
		renderHeader({ filterDropdownOpen: true, setGroupMode });
		fireEvent.click(screen.getByText("Location"));
		expect(setGroupMode).toHaveBeenCalledWith("location");
		expect(storage.get("sidebar-group-mode")).toBe("location");
	});

	test("toggling focusActiveGroup fires setter with updater", () => {
		const setFocusActiveGroup = vi.fn();
		renderHeader({ filterDropdownOpen: true, setFocusActiveGroup });
		fireEvent.click(screen.getByText("Hide unselected groups"));
		expect(setFocusActiveGroup).toHaveBeenCalledTimes(1);
		const updater = setFocusActiveGroup.mock.calls[0]?.[0];
		expect(typeof updater).toBe("function");
		expect(updater(true)).toBe(false);
		expect(updater(false)).toBe(true);
	});

	test("dropdown closed -> SORT label not rendered", () => {
		renderHeader({ filterDropdownOpen: false });
		expect(screen.queryByText("SORT")).toBeNull();
	});
});

describe("SidebarHeader - new session button", () => {
	test("fires onOpenNewSession on click", () => {
		const onOpenNewSession = vi.fn();
		renderHeader({ onOpenNewSession });
		fireEvent.click(screen.getByRole("button", { name: "New session" }));
		expect(onOpenNewSession).toHaveBeenCalledTimes(1);
	});
});

describe("SidebarHeader - radio menu items expose menuitemradio + aria-checked", () => {
	test("sort items use role='menuitemradio' with aria-checked matching active mode", () => {
		renderHeader({ filterDropdownOpen: true, sortMode: "alpha" });
		const radios = screen.getAllByRole("menuitemradio");
		// 2 sort + 2 group = 4 mutually-exclusive radio items.
		expect(radios.length).toBe(4);
		const alphaItem = radios.find((r) => r.textContent?.includes("Alphabetical"));
		expect(alphaItem?.getAttribute("aria-checked")).toBe("true");
		const dateItem = radios.find((r) => r.textContent?.includes("Newest first"));
		expect(dateItem?.getAttribute("aria-checked")).toBe("false");
	});

	test("'Hide unselected groups' is a menuitemcheckbox (independent toggle), not a radio", () => {
		renderHeader({ filterDropdownOpen: true, focusActiveGroup: true });
		const checkbox = screen.getByRole("menuitemcheckbox", { name: /Hide unselected groups/ });
		expect(checkbox.getAttribute("aria-checked")).toBe("true");
		// And it's NOT in the menuitemradio set.
		const radios = screen.getAllByRole("menuitemradio");
		expect(radios.every((r) => !r.textContent?.includes("Hide unselected"))).toBe(true);
	});

	test("group mode items use aria-checked matching active mode", () => {
		renderHeader({ filterDropdownOpen: true, groupMode: "location" });
		const radios = screen.getAllByRole("menuitemradio");
		const locItem = radios.find((r) => r.textContent?.includes("Location"));
		expect(locItem?.getAttribute("aria-checked")).toBe("true");
		const statusItem = radios.find((r) => r.textContent?.includes("Status"));
		expect(statusItem?.getAttribute("aria-checked")).toBe("false");
	});
});

describe("SidebarHeader - hover style swap on sort trigger", () => {
	test("non-default sort mode keeps secondary color on leave", () => {
		renderHeader({ sortMode: "alpha" });
		const btn = screen.getByRole("button", { name: "Sort and group options" }) as HTMLButtonElement;
		fireEvent.mouseEnter(btn);
		expect(btn.style.color).toBe("var(--text-primary)");
		fireEvent.mouseLeave(btn);
		expect(btn.style.color).toBe("var(--text-secondary)");
	});

	test("default sort+group restores muted color on leave", () => {
		renderHeader({ sortMode: "date", groupMode: "status" });
		const btn = screen.getByRole("button", { name: "Sort and group options" }) as HTMLButtonElement;
		fireEvent.mouseEnter(btn);
		expect(btn.style.color).toBe("var(--text-primary)");
		fireEvent.mouseLeave(btn);
		expect(btn.style.color).toBe("var(--text-muted)");
	});
});
