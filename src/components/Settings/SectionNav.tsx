interface Item<T extends string> {
	key: T;
	label: string;
	hidden?: boolean;
}

interface Props<T extends string> {
	items: Item<T>[];
	active: T;
	onSelect: (key: T) => void;
}

/** Vertical section nav used by Preferences and Guide tabs to switch sub-pages. */
export function SectionNav<T extends string>({ items, active, onSelect }: Props<T>) {
	return (
		<div
			style={{
				width: 120,
				flexShrink: 0,
				borderRight: "1px solid var(--border)",
				overflowY: "auto",
				padding: "8px 0",
			}}
		>
			{items
				.filter((item) => !item.hidden)
				.map((item) => (
					<button
						type="button"
						key={item.key}
						aria-current={active === item.key ? "page" : undefined}
						onClick={() => onSelect(item.key)}
						style={{
							display: "block",
							width: "100%",
							background: active === item.key ? "var(--item-selected)" : "none",
							border: "none",
							color: active === item.key ? "var(--text-primary)" : "var(--text-muted)",
							fontSize: 12,
							textAlign: "left",
							padding: "6px 12px",
							cursor: "pointer",
							fontFamily: "inherit",
						}}
						onMouseEnter={(e) => {
							if (active !== item.key) {
								e.currentTarget.style.background = "var(--item-hover)";
							}
						}}
						onMouseLeave={(e) => {
							if (active !== item.key) {
								e.currentTarget.style.background = "none";
							}
						}}
					>
						{item.label}
					</button>
				))}
		</div>
	);
}
