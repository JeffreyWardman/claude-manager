import { useRef, useState } from "react";

/**
 * Small "?" badge with hover-tooltip used in filter rows for inline help.
 * Tooltip is rendered via position: fixed for portal-like behaviour without
 * needing a portal target.
 */
export function InfoBadge({ label, tooltip }: { label: string; tooltip: string }) {
	const triggerRef = useRef<HTMLSpanElement>(null);
	const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
	const show = () => {
		const node = triggerRef.current;
		if (!node) {
			return;
		}
		const rect = node.getBoundingClientRect();
		const margin = 8;
		const tooltipWidth = 240;
		const center = rect.left + rect.width / 2;
		let left = center - tooltipWidth / 2;
		left = Math.max(margin, Math.min(left, window.innerWidth - tooltipWidth - margin));
		const placedTop = rect.top - margin;
		setPos({ left, top: placedTop });
	};
	const hide = () => setPos(null);
	return (
		<>
			{/* Outer span supplies the 24x24 hit target (WCAG 2.5.8); inner span
			    is the 14x14 visual badge. */}
			<span
				ref={triggerRef}
				role="button"
				aria-label={`${label} info`}
				tabIndex={0}
				onMouseEnter={show}
				onMouseLeave={hide}
				onFocus={show}
				onBlur={hide}
				style={{
					display: "inline-flex",
					alignItems: "center",
					justifyContent: "center",
					width: 24,
					height: 24,
					cursor: "help",
					userSelect: "none",
				}}
			>
				<span
					aria-hidden="true"
					style={{
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "center",
						width: 14,
						height: 14,
						borderRadius: "50%",
						border: "1px solid var(--border)",
						color: "var(--text-muted)",
						fontSize: 10,
						fontWeight: 600,
					}}
				>
					?
				</span>
			</span>
			{pos && (
				<span
					role="tooltip"
					style={{
						position: "fixed",
						left: pos.left,
						top: pos.top,
						transform: "translateY(-100%)",
						background: "var(--bg-main)",
						color: "var(--text-primary)",
						border: "1px solid var(--border)",
						borderRadius: 4,
						padding: "6px 8px",
						fontSize: 10,
						fontWeight: 400,
						lineHeight: 1.4,
						width: 240,
						boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
						zIndex: 2000,
						pointerEvents: "none",
						whiteSpace: "normal",
					}}
				>
					{tooltip}
				</span>
			)}
		</>
	);
}

/** Label + InfoBadge + value-cell row used in the Filters section. */
export function FilterRow({
	label,
	tooltip,
	children,
}: {
	label: string;
	tooltip: string;
	children: React.ReactNode;
}) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 8,
				fontSize: 11,
				color: "var(--text-primary)",
				marginBottom: 8,
			}}
		>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 4,
					width: 130,
					flexShrink: 0,
				}}
			>
				<span>{label}</span>
				<InfoBadge label={label} tooltip={tooltip} />
			</div>
			{children}
		</div>
	);
}

/**
 * Numeric input with draft state and explicit commit-on-blur. The parent owns
 * the draft string; this component handles focus styling and validation.
 */
export function NumberField({
	value,
	onChange,
	onCommit,
	onRevert,
	ariaLabel,
	width = 72,
	prefix,
}: {
	value: string;
	onChange: (v: string) => void;
	onCommit: (n: number) => void;
	onRevert: () => void;
	ariaLabel: string;
	width?: number;
	prefix?: string;
}) {
	const [focused, setFocused] = useState(false);
	return (
		<div
			style={{
				display: "inline-flex",
				alignItems: "center",
				gap: 4,
				width,
				background: "var(--bg-main)",
				border: `1px solid ${focused ? "var(--accent)" : "var(--border)"}`,
				borderRadius: 4,
				padding: "4px 6px",
				boxSizing: "border-box",
			}}
		>
			{prefix && <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{prefix}</span>}
			<input
				type="text"
				className="nf-input"
				inputMode="numeric"
				pattern="[0-9]*"
				aria-label={ariaLabel}
				value={value}
				onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
				onFocus={() => setFocused(true)}
				onBlur={() => {
					setFocused(false);
					const n = Number(value);
					if (Number.isFinite(n) && n >= 1) {
						onCommit(Math.floor(n));
					} else {
						onRevert();
					}
				}}
				style={{
					flex: 1,
					width: "100%",
					background: "transparent",
					border: "none",
					color: "var(--text-primary)",
					fontSize: 11,
					padding: 0,
					outline: "none",
					minWidth: 0,
				}}
			/>
		</div>
	);
}
