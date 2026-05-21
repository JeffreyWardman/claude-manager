import type { RefObject } from "react";
import { noAutocorrect } from "../../utils";

interface Props {
	value: string;
	onChange: (next: string) => void;
	width: number;
	inputRef: RefObject<HTMLInputElement | null>;
}

/** Sidebar search input. Shows placeholder with `@group: @tab: @folder:` hints when wide enough. */
export function SidebarSearch({ value, onChange, width, inputRef }: Props) {
	return (
		<div style={{ padding: "0 8px 4px", flexShrink: 0, position: "relative" }}>
			{!value && (
				<div
					style={{
						position: "absolute",
						top: 0,
						left: 8,
						right: 8,
						bottom: 4,
						display: "flex",
						alignItems: "center",
						padding: "0 8px",
						fontSize: 11,
						fontFamily: "inherit",
						pointerEvents: "none",
						overflow: "hidden",
						whiteSpace: "nowrap",
					}}
				>
					<span style={{ color: "var(--text-muted)" }}>Search</span>
					{width > 200 && (
						<span style={{ color: "var(--text-very-muted)" }}> (@group: @tab: @folder:)</span>
					)}
				</div>
			)}
			<input
				ref={inputRef}
				aria-label="Search sessions and groups"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				{...noAutocorrect}
				onKeyDown={(e) => {
					if (e.key === "Escape") {
						onChange("");
						inputRef.current?.blur();
					}
				}}
				style={{
					position: "relative",
					zIndex: 1,
					width: "100%",
					background: value ? "var(--bg-main)" : "transparent",
					border: "1px solid var(--border)",
					borderRadius: 6,
					color: "var(--text-primary)",
					fontSize: 11,
					padding: "4px 8px",
					outline: "none",
					fontFamily: "inherit",
				}}
			/>
		</div>
	);
}
