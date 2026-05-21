import { StorageKeys, writeBool, writeString } from "../../../storage";
import { defaultShell, noAutocorrect } from "../../../utils";
import { SECTION_HEADER_STYLE } from "./sharedStyles";

interface Props {
	skipPermissions: boolean;
	setSkipPermissions: (v: boolean) => void;
	pendingReload: boolean;
	setPendingReload: (v: boolean) => void;
	aliveSessionCount: number;
	onReloadActiveSessions: () => void;
	customShell: string;
	setCustomShell: (v: string) => void;
}

export function GeneralSection({
	skipPermissions,
	setSkipPermissions,
	pendingReload,
	setPendingReload,
	aliveSessionCount,
	onReloadActiveSessions,
	customShell,
	setCustomShell,
}: Props) {
	return (
		<>
			<div style={SECTION_HEADER_STYLE}>SESSION DEFAULTS</div>
			<label
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					cursor: "pointer",
					fontSize: 12,
					color: "var(--text-secondary)",
				}}
			>
				<input
					type="checkbox"
					checked={skipPermissions}
					onChange={(e) => {
						const val = e.target.checked;
						setSkipPermissions(val);
						writeBool(StorageKeys.skipPermissions, val);
						if (aliveSessionCount > 0) {
							setPendingReload(true);
						}
					}}
					style={{ accentColor: "var(--accent)" }}
				/>
				Use --dangerously-skip-permissions
			</label>
			<div
				style={{
					fontSize: 10,
					color: "var(--text-muted)",
					marginTop: 4,
					marginLeft: 24,
				}}
			>
				Applies immediately to new sessions. Reload active sessions to apply retroactively.
			</div>
			{pendingReload && aliveSessionCount > 0 && (
				<div
					style={{
						marginTop: 8,
						marginLeft: 24,
						display: "flex",
						alignItems: "center",
						gap: 8,
					}}
				>
					<button
						type="button"
						onClick={() => {
							onReloadActiveSessions();
							setPendingReload(false);
						}}
						style={{
							fontSize: 11,
							padding: "4px 12px",
							minHeight: 24,
							background: "var(--accent)",
							color: "var(--bg-main)",
							border: "none",
							borderRadius: 4,
							cursor: "pointer",
						}}
					>
						Reload {aliveSessionCount} active session
						{aliveSessionCount === 1 ? "" : "s"}
					</button>
					<span style={{ fontSize: 10, color: "var(--text-muted)" }}>
						In-progress work will be interrupted
					</span>
				</div>
			)}
			<div style={{ ...SECTION_HEADER_STYLE, marginTop: 16 }}>DEFAULT SHELL</div>
			<input
				aria-label="Default shell"
				value={customShell}
				onChange={(e) => {
					setCustomShell(e.target.value);
					writeString(StorageKeys.defaultShell, e.target.value);
				}}
				placeholder={defaultShell()}
				{...noAutocorrect}
				style={{
					background: "var(--bg-main)",
					border: "1px solid var(--border)",
					borderRadius: 4,
					padding: "6px 8px",
					color: "var(--text-primary)",
					fontSize: 12,
					fontFamily: "monospace",
					width: "100%",
					outline: "none",
				}}
			/>
			<div
				style={{
					fontSize: 10,
					color: "var(--text-muted)",
					marginTop: 4,
				}}
			>
				Shell used for the Terminal tab. Leave blank for system default.
			</div>
		</>
	);
}
