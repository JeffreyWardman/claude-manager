import type { GroupMode, SortMode, StatusFilter } from "../../sidebarUtils";
import { StorageKeys, writeString } from "../../storage";
import { hoverColor, iconBtn, popoverPanelStyle, sectionLabel } from "./styles";

const SORT_MODES = [
	["date", "Newest first"],
	["alpha", "Alphabetical"],
] satisfies [SortMode, string][];

const GROUP_MODES = [
	["status", "Status"],
	["location", "Location"],
] satisfies [GroupMode, string][];

interface Props {
	windowNumber: number;
	statusFilter: StatusFilter;
	setStatusFilter: (next: StatusFilter) => void;
	sortMode: SortMode;
	setSortMode: (mode: SortMode) => void;
	groupMode: GroupMode;
	setGroupMode: (mode: GroupMode) => void;
	focusActiveGroup: boolean;
	setFocusActiveGroup: React.Dispatch<React.SetStateAction<boolean>>;
	filterDropdownOpen: boolean;
	setFilterDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
	onOpenNewSession: () => void;
}

/** Sidebar top bar: logo + window number, status-filter cycle, sort/group dropdown, new-session button. */
export function SidebarHeader({
	windowNumber,
	statusFilter,
	setStatusFilter,
	sortMode,
	setSortMode,
	groupMode,
	setGroupMode,
	focusActiveGroup,
	setFocusActiveGroup,
	filterDropdownOpen,
	setFilterDropdownOpen,
	onOpenNewSession,
}: Props) {
	const cycleStatusFilter = () => {
		const next: StatusFilter =
			statusFilter === "all" ? "active" : statusFilter === "active" ? "offline" : "all";
		setStatusFilter(next);
		writeString(StorageKeys.sidebarStatusFilter, next);
	};

	return (
		<div
			data-tauri-drag-region
			className="flex items-center justify-between px-4"
			style={{ paddingTop: 32, paddingBottom: 16, flexShrink: 0 }}
		>
			<div
				style={{
					display: "inline-flex",
					alignItems: "center",
					gap: 8,
					overflow: "hidden",
					minWidth: 0,
					userSelect: "none",
					WebkitUserSelect: "none",
				}}
			>
				<svg
					width={22}
					height={22}
					viewBox="0 0 64 64"
					style={{ display: "block", flexShrink: 0 }}
					aria-hidden="true"
				>
					<title>Claude Manager</title>
					<rect x={0} y={0} width={29.44} height={29.44} rx={8.24} fill="#D97757" />
					<rect x={34.56} y={0} width={29.44} height={29.44} rx={8.24} fill="#6B8E5A" />
					<rect x={0} y={34.56} width={29.44} height={29.44} rx={8.24} fill="#4A3526" />
					<rect
						x={34.56}
						y={34.56}
						width={29.44}
						height={29.44}
						rx={8.24}
						fill="#D97757"
						opacity={0.55}
					/>
				</svg>
				<span
					style={{
						fontSize: 16,
						lineHeight: 1.2,
						fontFamily:
							'-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif',
						letterSpacing: "-0.3px",
						color: "var(--text-primary)",
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
					}}
				>
					<span style={{ fontWeight: 600 }}>Claude</span>{" "}
					<span style={{ fontWeight: 400, color: "var(--text-muted)" }}>Manager</span>
					{windowNumber > 1 && (
						<span style={{ fontWeight: 400, color: "var(--text-very-muted)", marginLeft: 6 }}>
							({windowNumber})
						</span>
					)}
				</span>
			</div>
			<div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
				<button
					type="button"
					onClick={cycleStatusFilter}
					aria-label={`Filter: ${statusFilter}. Click to cycle.`}
					title={`Filter: ${statusFilter}`}
					style={{
						...iconBtn,
						fontSize: 10,
						fontWeight: 600,
						letterSpacing: "0.04em",
						color: "var(--text-secondary)",
					}}
					{...hoverColor("var(--text-secondary)", "var(--text-primary)")}
				>
					{statusFilter === "all" ? "ALL" : statusFilter === "active" ? "ACTIVE" : "OFF"}
				</button>
				<div style={{ position: "relative" }}>
					<button
						type="button"
						onClick={(e) => {
							e.stopPropagation();
							setFilterDropdownOpen((o) => !o);
						}}
						aria-label="Sort and group options"
						aria-haspopup="menu"
						aria-expanded={filterDropdownOpen}
						title="Sort & group"
						style={{
							...iconBtn,
							fontSize: 12,
							color:
								sortMode !== "date" || groupMode !== "status"
									? "var(--text-secondary)"
									: "var(--text-muted)",
						}}
						onMouseEnter={(e) => {
							e.currentTarget.style.color = "var(--text-primary)";
						}}
						onMouseLeave={(e) => {
							e.currentTarget.style.color =
								sortMode !== "date" || groupMode !== "status"
									? "var(--text-secondary)"
									: "var(--text-muted)";
						}}
					>
						↕
					</button>
					{filterDropdownOpen && (
						<div
							role="menu"
							onMouseDown={(e) => e.stopPropagation()}
							style={{
								...popoverPanelStyle,
								position: "absolute",
								top: "100%",
								right: 0,
								marginTop: 4,
								minWidth: 160,
							}}
						>
							<div style={{ padding: "4px 12px 2px", ...sectionLabel }}>SORT</div>
							{SORT_MODES.map(([val, label]) => (
								<RadioMenuItem
									key={val}
									checked={sortMode === val}
									label={label}
									onSelect={() => {
										setSortMode(val);
										writeString(StorageKeys.sidebarSortMode, val);
									}}
								/>
							))}

							<MenuDivider />
							<div style={{ padding: "4px 12px 2px", ...sectionLabel }}>GROUP BY</div>
							{GROUP_MODES.map(([val, label]) => (
								<RadioMenuItem
									key={val}
									checked={groupMode === val}
									label={label}
									onSelect={() => {
										setGroupMode(val);
										writeString(StorageKeys.sidebarGroupMode, val);
									}}
								/>
							))}

							<MenuDivider />
							<RadioMenuItem
								checked={focusActiveGroup}
								label="Hide unselected groups"
								onSelect={() => setFocusActiveGroup((f) => !f)}
								role="menuitemcheckbox"
							/>
						</div>
					)}
				</div>
				<button
					type="button"
					onClick={onOpenNewSession}
					aria-label="New session"
					title="New session (⌘⇧N)"
					style={{ ...iconBtn, fontSize: 20, color: "var(--accent)" }}
					{...hoverColor("var(--accent)", "var(--text-primary)")}
				>
					+
				</button>
			</div>
		</div>
	);
}

function MenuDivider() {
	return <div style={{ borderTop: "1px solid var(--border)", margin: "4px 0" }} />;
}

interface RadioMenuItemProps {
	checked: boolean;
	label: string;
	onSelect: () => void;
	/**
	 * `menuitemradio` (default) for one-of-N mutually-exclusive choices, or
	 * `menuitemcheckbox` for independent boolean toggles. Screen readers
	 * announce them differently — the affordance must match the semantics.
	 */
	role?: "menuitemradio" | "menuitemcheckbox";
}

function RadioMenuItem({ checked, label, onSelect, role = "menuitemradio" }: RadioMenuItemProps) {
	return (
		// biome-ignore lint/a11y/useAriaPropsSupportedByRole: role is dynamic but always menuitemradio or menuitemcheckbox — both support aria-checked
		<button
			type="button"
			role={role}
			aria-checked={checked}
			onClick={onSelect}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 6,
				width: "100%",
				background: "none",
				border: "none",
				color: "var(--text-secondary)",
				fontSize: 12,
				textAlign: "left",
				padding: "4px 12px",
				cursor: "pointer",
				fontFamily: "inherit",
			}}
			onMouseEnter={(e) => {
				e.currentTarget.style.background = "var(--item-hover)";
			}}
			onMouseLeave={(e) => {
				e.currentTarget.style.background = "none";
			}}
		>
			<span
				style={{
					width: 6,
					height: 6,
					borderRadius: "50%",
					background: checked ? "var(--accent)" : "transparent",
					border: `1px solid ${checked ? "var(--accent)" : "var(--border)"}`,
					flexShrink: 0,
				}}
			/>
			{label}
		</button>
	);
}
