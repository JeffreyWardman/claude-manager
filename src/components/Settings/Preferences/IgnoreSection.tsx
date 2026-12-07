import { useDraftField } from "../../../hooks/useDraftField";
import { StorageKeys, writeString } from "../../../storage";
import { noAutocorrect } from "../../../utils";
import { FilterRow, InfoBadge, NumberField } from "../filterHelpers";
import { SECTION_HEADER_STYLE } from "./sharedStyles";

interface Props {
	hideStaleEnabled: boolean;
	hideStaleMin: number;
	onChangeHideStale: (enabled: boolean, min: number) => void;
	hideOldEnabled: boolean;
	hideOldDays: number;
	onChangeHideOld: (enabled: boolean, days: number) => void;
	maxSessions: number;
	onChangeMaxSessions: (n: number) => void;
	ignorePatterns: string;
	setIgnorePatterns: (v: string) => void;
}

export function IgnoreSection({
	hideStaleEnabled,
	hideStaleMin,
	onChangeHideStale,
	hideOldEnabled,
	hideOldDays,
	onChangeHideOld,
	maxSessions,
	onChangeMaxSessions,
	ignorePatterns,
	setIgnorePatterns,
}: Props) {
	const hideStaleMinField = useDraftField(hideStaleMin);
	const hideOldDaysField = useDraftField(hideOldDays);
	const maxSessionsField = useDraftField(maxSessions);

	return (
		<>
			<div style={{ ...SECTION_HEADER_STYLE, marginBottom: 8 }}>FILTERS</div>

			<FilterRow
				label="Hide stale"
				tooltip="Hide offline sessions that are at least 1 day old and have fewer than the threshold of user messages."
			>
				<input
					type="checkbox"
					aria-label="Hide stale enabled"
					checked={hideStaleEnabled}
					onChange={(e) => onChangeHideStale(e.target.checked, hideStaleMin)}
				/>
				<NumberField
					value={hideStaleMinField.draft}
					onChange={hideStaleMinField.setDraft}
					onCommit={(n) => onChangeHideStale(hideStaleEnabled, n)}
					onRevert={hideStaleMinField.revert}
					ariaLabel="Min messages"
					prefix="<"
				/>
				<span style={{ color: "var(--text-muted)" }}>messages</span>
			</FilterRow>

			<FilterRow label="Hide old" tooltip="Hide offline sessions older than the threshold of days.">
				<input
					type="checkbox"
					aria-label="Hide old enabled"
					checked={hideOldEnabled}
					onChange={(e) => onChangeHideOld(e.target.checked, hideOldDays)}
				/>
				<NumberField
					value={hideOldDaysField.draft}
					onChange={hideOldDaysField.setDraft}
					onCommit={(n) => onChangeHideOld(hideOldEnabled, n)}
					onRevert={hideOldDaysField.revert}
					ariaLabel="Days"
				/>
				<span style={{ color: "var(--text-muted)" }}>days</span>
			</FilterRow>

			<FilterRow
				label="Max sessions"
				tooltip="Cap the total number of sessions shown. Active and grouped sessions are always retained; other offline sessions fill the remaining slots, newest first. Default 50."
			>
				<span style={{ visibility: "hidden" }}>
					<input type="checkbox" aria-hidden="true" tabIndex={-1} />
				</span>
				<NumberField
					value={maxSessionsField.draft}
					onChange={maxSessionsField.setDraft}
					onCommit={(n) => onChangeMaxSessions(n)}
					onRevert={maxSessionsField.revert}
					ariaLabel="Max sessions"
				/>
			</FilterRow>

			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 4,
					fontSize: 11,
					color: "var(--text-primary)",
					marginTop: 12,
					marginBottom: 4,
					width: 130,
				}}
			>
				<span>Ignore patterns</span>
				<InfoBadge
					label="Ignore patterns"
					tooltip="One pattern per line. Matches session name and path (relative to home). Supports globs (*, **, ?). Prefix with ! to un-ignore. Lines starting with # are comments."
				/>
			</div>
			<textarea
				aria-label="Ignore patterns"
				ref={(el) => {
					if (el) {
						el.style.height = "auto";
						el.style.height = `${Math.max(80, el.scrollHeight)}px`;
					}
				}}
				value={ignorePatterns}
				onChange={(e) => {
					setIgnorePatterns(e.target.value);
					writeString(StorageKeys.ignorePatterns, e.target.value);
				}}
				placeholder=""
				{...noAutocorrect}
				style={{
					width: "100%",
					minHeight: 80,
					marginTop: 4,
					overflow: "hidden",
					background: "var(--bg-main)",
					border: "1px solid var(--border)",
					borderRadius: 4,
					color: "var(--text-primary)",
					fontSize: 11,
					padding: "8px",
					outline: "none",
					fontFamily: "Menlo, Monaco, 'Courier New', monospace",
					resize: "vertical",
					lineHeight: 1.5,
				}}
			/>
		</>
	);
}
