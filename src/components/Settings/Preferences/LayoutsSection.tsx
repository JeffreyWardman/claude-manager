import { LAYOUT_ORDER as TILING_OPTIONS } from "../../../groupOps";
import type { PaneLayout } from "../../../types";
import { LayoutIcon } from "../../LayoutIcon";
import { SECTION_HEADER_STYLE } from "./sharedStyles";

interface Props {
	enabledLayouts: PaneLayout[];
	onChangeEnabledLayouts: (next: PaneLayout[]) => void;
}

export function LayoutsSection({ enabledLayouts, onChangeEnabledLayouts }: Props) {
	return (
		<>
			<div style={SECTION_HEADER_STYLE}>TILING LAYOUTS</div>
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(4, 1fr)",
					gap: 6,
				}}
			>
				{TILING_OPTIONS.map((layout) => {
					const enabled = enabledLayouts.includes(layout);
					const isLocked = layout === "1x1";
					return (
						<button
							type="button"
							key={layout}
							aria-label={`Layout ${layout}${isLocked ? " (always enabled)" : ""}`}
							aria-pressed={enabled}
							aria-disabled={isLocked || undefined}
							onClick={() => {
								if (isLocked) {
									return;
								}
								const next = enabled
									? enabledLayouts.filter((l) => l !== layout)
									: [...enabledLayouts, layout];
								onChangeEnabledLayouts(next);
							}}
							style={{
								background: enabled ? "var(--bg-main)" : "transparent",
								border: `1px solid ${enabled ? "var(--accent)" : "var(--border)"}`,
								borderRadius: 6,
								padding: "8px 4px",
								cursor: isLocked ? "default" : "pointer",
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								gap: 4,
								opacity: enabled ? 1 : 0.4,
								transition: "all 0.1s",
							}}
						>
							<div
								style={{
									color: enabled ? "var(--text-primary)" : "var(--text-muted)",
								}}
							>
								<LayoutIcon layout={layout} />
							</div>
							<span
								style={{
									fontSize: 10,
									fontWeight: 600,
									letterSpacing: "0.02em",
									color: enabled ? "var(--text-secondary)" : "var(--text-muted)",
								}}
							>
								{layout}
							</span>
						</button>
					);
				})}
			</div>
		</>
	);
}
