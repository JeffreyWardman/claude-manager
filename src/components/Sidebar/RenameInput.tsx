import { type RefObject, useRef } from "react";
import { noAutocorrect } from "../../utils";

interface Props {
	value: string;
	inputRef: RefObject<HTMLInputElement | null>;
	ariaLabel: string;
	fontSize: number;
	onChange: (next: string) => void;
	onCommit: () => void;
	onCancel: () => void;
}

/**
 * Inline rename `<input>` shared by SessionRow / GroupRow / GroupSlot.
 *
 * Escape sets a local `cancelledRef` so the resulting onBlur (fired during
 * the input's unmount) does not commit the in-progress value. Without this
 * flag pressing Escape would persist the typed text rather than discard it.
 */
export function RenameInput({
	value,
	inputRef,
	ariaLabel,
	fontSize,
	onChange,
	onCommit,
	onCancel,
}: Props) {
	const cancelledRef = useRef(false);
	return (
		<input
			aria-label={ariaLabel}
			ref={inputRef}
			value={value}
			{...noAutocorrect}
			onChange={(e) => onChange(e.target.value)}
			onKeyDown={(e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					onCommit();
				}
				if (e.key === "Escape") {
					e.preventDefault();
					cancelledRef.current = true;
					onCancel();
				}
			}}
			onBlur={() => {
				if (cancelledRef.current) {
					cancelledRef.current = false;
					return;
				}
				onCommit();
			}}
			onClick={(e) => e.stopPropagation()}
			onMouseDown={(e) => e.stopPropagation()}
			style={{
				flex: 1,
				background: "var(--bg-main)",
				border: "1px solid var(--accent)",
				borderRadius: 4,
				color: "var(--text-primary)",
				fontSize,
				padding: "2px 4px",
				outline: "none",
				fontFamily: "inherit",
			}}
		/>
	);
}
