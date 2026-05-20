/**
 * Small typography helpers shared by the in-app Guide tab. Kept close to the tab
 * since they're documentation-only formatting (paragraphs, keyboard chip,
 * inline code, two-column tables).
 */

export function P({ children }: { children: React.ReactNode }) {
	return <p style={{ margin: "4px 0" }}>{children}</p>;
}

export function Kbd({ children }: { children: React.ReactNode }) {
	return (
		<kbd
			style={{
				fontSize: 11,
				color: "var(--text-muted)",
				background: "var(--bg-main)",
				border: "1px solid var(--border)",
				borderRadius: 4,
				padding: "2px 4px",
				fontFamily: "inherit",
			}}
		>
			{children}
		</kbd>
	);
}

export function Code({ children }: { children: React.ReactNode }) {
	return (
		<code
			style={{
				fontSize: 11,
				color: "var(--accent)",
				background: "var(--bg-main)",
				borderRadius: 4,
				padding: "2px 4px",
			}}
		>
			{children}
		</code>
	);
}

export function Table({ rows }: { rows: [string, string][] }) {
	return (
		<div style={{ margin: "6px 0" }}>
			{rows.map(([left, right]) => (
				<div
					key={left}
					style={{
						display: "flex",
						gap: 12,
						padding: "4px 0",
						borderBottom: "1px solid var(--border)",
					}}
				>
					<span
						style={{
							fontWeight: 500,
							color: "var(--text-primary)",
							minWidth: 110,
							flexShrink: 0,
							fontSize: 11,
						}}
					>
						{left}
					</span>
					<span style={{ fontSize: 11 }}>{right}</span>
				</div>
			))}
		</div>
	);
}
