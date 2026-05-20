import { useEffect, useRef } from "react";

export function useFocusTrap(
	dialogRef: React.RefObject<HTMLDivElement | null>,
	onEscape?: () => void,
): void {
	const onEscapeRef = useRef(onEscape);
	onEscapeRef.current = onEscape;

	// biome-ignore lint/correctness/useExhaustiveDependencies: dialogRef is a stable ref; onEscape is read from ref to avoid resubscribing on every render
	useEffect(() => {
		const previouslyFocused =
			document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const handleKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && onEscapeRef.current) {
				onEscapeRef.current();
			}
			if (e.key === "Tab" && dialogRef.current) {
				// Exclude disabled/aria-hidden controls — Shift+Tabbing into a
				// non-focusable boundary element makes the browser fall through
				// to the next real focusable, breaking the trap.
				const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
					'button:not([disabled]):not([aria-hidden="true"]), ' +
						'[href]:not([aria-hidden="true"]), ' +
						'input:not([disabled]):not([aria-hidden="true"]), ' +
						'select:not([disabled]):not([aria-hidden="true"]), ' +
						'textarea:not([disabled]):not([aria-hidden="true"]), ' +
						'[tabindex]:not([tabindex="-1"]):not([aria-hidden="true"])',
				);
				if (focusable.length === 0) {
					return;
				}
				const first = focusable[0];
				const last = focusable[focusable.length - 1];
				if (e.shiftKey && document.activeElement === first) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && document.activeElement === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};
		window.addEventListener("keydown", handleKey);
		return () => {
			window.removeEventListener("keydown", handleKey);
			previouslyFocused?.focus();
		};
	}, []);
}
