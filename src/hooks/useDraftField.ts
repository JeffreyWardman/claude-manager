import { useEffect, useState } from "react";

export interface DraftField {
	draft: string;
	setDraft: (next: string) => void;
	revert: () => void;
}

/**
 * Manages a string "draft" of a committed numeric value (typical for the
 * <NumberField> pattern where the user can type freely until they commit or
 * revert). The draft re-syncs from `value` whenever the upstream value
 * changes — keeps the field in step with external resets.
 */
export function useDraftField(value: number): DraftField {
	const [draft, setDraft] = useState(String(value));
	useEffect(() => {
		setDraft(String(value));
	}, [value]);
	return {
		draft,
		setDraft,
		revert: () => setDraft(String(value)),
	};
}
