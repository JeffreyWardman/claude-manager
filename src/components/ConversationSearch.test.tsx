import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ConversationSearch } from "./ConversationSearch";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
	invoke: (...args: unknown[]) => invokeMock(...args),
}));

async function flush(times = 5): Promise<void> {
	for (let i = 0; i < times; i++) {
		await Promise.resolve();
	}
}

interface Hit {
	session_id: string;
	project_name: string;
	cwd: string;
	snippet: string;
	match_count: number;
	last_modified: number;
}

function makeHit(over: Partial<Hit> = {}): Hit {
	return {
		session_id: "s1",
		project_name: "proj",
		cwd: "/x",
		snippet: "the quick brown",
		match_count: 1,
		last_modified: 0,
		...over,
	};
}

beforeEach(() => {
	invokeMock.mockReset();
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

function renderSearch(over: { onClose?: () => void; onSelect?: (id: string) => void } = {}) {
	const onClose = over.onClose ?? vi.fn();
	const onSelect = over.onSelect ?? vi.fn();
	render(<ConversationSearch configDir="/p" onClose={onClose} onSelect={onSelect} />);
	return { onClose, onSelect };
}

describe("ConversationSearch", () => {
	test("renders dialog with input focused on mount", () => {
		renderSearch();
		const input = screen.getByLabelText("Search conversations") as HTMLInputElement;
		expect(input).toBeTruthy();
		expect(document.activeElement).toBe(input);
	});

	test("short query shows hint", () => {
		renderSearch();
		expect(screen.getByText(/at least 2 characters/i)).toBeTruthy();
	});

	test("typing 2+ chars triggers debounced search", async () => {
		invokeMock.mockResolvedValue([makeHit({ session_id: "a" })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "hello" } });
		});
		// Before 250ms timer fires, no invoke yet.
		expect(invokeMock).not.toHaveBeenCalled();
		await act(async () => {
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(invokeMock).toHaveBeenCalledWith("search_conversations", {
			configDir: "/p",
			query: "hello",
			limit: 50,
		});
	});

	test("shows 'Searching…' state then results", async () => {
		let resolveSearch!: (h: Hit[]) => void;
		invokeMock.mockImplementation(
			() =>
				new Promise<Hit[]>((r) => {
					resolveSearch = r;
				}),
		);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "abc" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(screen.getByText(/Searching/)).toBeTruthy();
		await act(async () => {
			resolveSearch([makeHit({ snippet: "abc xyz" })]);
			await flush();
		});
		expect(screen.getByText(/proj/)).toBeTruthy();
	});

	test("empty results shows 'No matches.'", async () => {
		invokeMock.mockResolvedValue([]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(screen.getByText("No matches.")).toBeTruthy();
	});

	test("Escape closes the dialog", () => {
		const { onClose } = renderSearch();
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
		expect(onClose).toHaveBeenCalled();
	});

	test("ArrowDown / ArrowUp navigate results", async () => {
		invokeMock.mockResolvedValue([
			makeHit({ session_id: "a", project_name: "alpha" }),
			makeHit({ session_id: "b", project_name: "bravo" }),
			makeHit({ session_id: "c", project_name: "charlie" }),
		]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "xx" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		const dialog = screen.getByRole("dialog");
		fireEvent.keyDown(dialog, { key: "ArrowDown" });
		const items = screen.getAllByRole("option");
		expect(items[1].getAttribute("aria-selected")).toBe("true");
		fireEvent.keyDown(dialog, { key: "ArrowDown" });
		expect(screen.getAllByRole("option")[2].getAttribute("aria-selected")).toBe("true");
		fireEvent.keyDown(dialog, { key: "ArrowUp" });
		expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
	});

	test("Enter selects the active result", async () => {
		invokeMock.mockResolvedValue([makeHit({ session_id: "first" })]);
		const { onSelect } = renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "ok" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
		expect(onSelect).toHaveBeenCalledWith("first");
	});

	test("Enter on empty results is a no-op", () => {
		const { onSelect } = renderSearch();
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("mouse enter sets active row", async () => {
		invokeMock.mockResolvedValue([makeHit({ session_id: "a" }), makeHit({ session_id: "b" })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		const items = screen.getAllByRole("option");
		fireEvent.mouseEnter(items[1]);
		expect(items[1].getAttribute("aria-selected")).toBe("true");
	});

	test("clicking a result calls onSelect with its id", async () => {
		invokeMock.mockResolvedValue([makeHit({ session_id: "clicked" })]);
		const { onSelect } = renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		fireEvent.click(screen.getAllByRole("option")[0]);
		expect(onSelect).toHaveBeenCalledWith("clicked");
	});

	test("input is wired to listbox via aria-controls and aria-activedescendant", async () => {
		invokeMock.mockResolvedValue([makeHit({ session_id: "a" }), makeHit({ session_id: "b" })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations") as HTMLInputElement;
		expect(input.getAttribute("aria-controls")).toBe("conversation-search-listbox");
		await act(async () => {
			fireEvent.change(input, { target: { value: "xx" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(input.getAttribute("aria-activedescendant")).toBe("conversation-search-opt-a");
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowDown" });
		expect(input.getAttribute("aria-activedescendant")).toBe("conversation-search-opt-b");
	});

	test("listbox has id; each option has matching `conversation-search-opt-<sid>` id", async () => {
		invokeMock.mockResolvedValue([makeHit({ session_id: "xyz" })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		const listbox = document.querySelector("#conversation-search-listbox");
		expect(listbox).toBeTruthy();
		const option = document.querySelector("#conversation-search-opt-xyz");
		expect(option).toBeTruthy();
	});

	test("backdrop click closes the dialog", () => {
		const { onClose } = renderSearch();
		const backdrop = screen.getByRole("presentation");
		fireEvent.click(backdrop);
		expect(onClose).toHaveBeenCalled();
	});

	test("clicking inside the dialog does NOT close it", () => {
		const { onClose } = renderSearch();
		fireEvent.click(screen.getByRole("dialog"));
		expect(onClose).not.toHaveBeenCalled();
	});

	test("singular 'match' label for match_count=1", async () => {
		invokeMock.mockResolvedValue([makeHit({ match_count: 1 })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(screen.getByText("1 match")).toBeTruthy();
	});

	test("plural 'matches' label for match_count!=1", async () => {
		invokeMock.mockResolvedValue([makeHit({ match_count: 7 })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(screen.getByText("7 matches")).toBeTruthy();
	});

	test("snippet highlights query (case-insensitive)", async () => {
		invokeMock.mockResolvedValue([makeHit({ snippet: "the QUICK brown quick fox" })]);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "quick" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		const marks = document.querySelectorAll("mark");
		expect(marks.length).toBe(2);
	});

	test("invoke rejection clears results without crashing", async () => {
		invokeMock.mockRejectedValue(new Error("rpc"));
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "qq" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		expect(screen.getByText("No matches.")).toBeTruthy();
	});

	test("typing then clearing back to <2 chars cancels in-flight invoke", async () => {
		let resolveSearch!: (h: Hit[]) => void;
		invokeMock.mockImplementation(
			() =>
				new Promise<Hit[]>((r) => {
					resolveSearch = r;
				}),
		);
		renderSearch();
		const input = screen.getByLabelText("Search conversations");
		await act(async () => {
			fireEvent.change(input, { target: { value: "abc" } });
			vi.advanceTimersByTime(250);
			await flush();
		});
		await act(async () => {
			fireEvent.change(input, { target: { value: "" } });
			await flush();
		});
		// Late resolution should not put stale results back in DOM.
		await act(async () => {
			resolveSearch([makeHit({ project_name: "STALE" })]);
			await flush();
		});
		expect(screen.queryByText("STALE")).toBeNull();
	});
});
