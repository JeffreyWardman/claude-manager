import { Kbd } from "./docElements";

const HOTKEYS = [
	{ keys: "⌘K", desc: "Command palette" },
	{ keys: "⌘⇧F", desc: "Find in conversations" },
	{ keys: "⌘P", desc: "Settings" },
	{ keys: "⌘N", desc: "New window" },
	{ keys: "⌘⇧N / ⌘T", desc: "New session" },
	{ keys: "⌘M", desc: "Minimize window" },
	{ keys: "⌘W", desc: "Delete session" },
	{ keys: "⌘⌫", desc: "Delete group or session" },
	{ keys: "⌘B", desc: "Toggle sidebar" },
	{ keys: "⌃Tab", desc: "Next group" },
	{ keys: "⌃⇧Tab", desc: "Previous group" },
	{ keys: "↑ / ↓", desc: "Navigate sessions" },
	{ keys: "Enter", desc: "Rename selected" },
	{ keys: "⌘1–9", desc: "Jump to group" },
];

export function HotkeysTab() {
	return (
		<div style={{ flex: 1, overflowY: "auto", paddingRight: 12 }}>
			{HOTKEYS.map(({ keys, desc }) => (
				<div
					key={keys}
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						padding: "6px 0",
						borderBottom: "1px solid var(--border)",
					}}
				>
					<span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{desc}</span>
					<Kbd>{keys}</Kbd>
				</div>
			))}
		</div>
	);
}
