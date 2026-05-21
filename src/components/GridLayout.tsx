import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePointerDrag } from "../hooks/usePointerDrag";
import type { ActivityState } from "../hooks/usePtyActivity";
import { LAYOUT_DEFS } from "../layouts";
import type { ClaudeSession, PaneGroup } from "../types";
import { MainPane } from "./MainPane";

const AREA_NAMES = ["a", "b", "c", "d", "e", "f"];
const MIN_FRACTION = 0.08;

function sumArr(a: number[]): number {
	return a.reduce((s, x) => s + x, 0);
}

interface ColDividerSegment {
	boundary: number;
	rowStart: number;
	rowEnd: number;
}
interface RowDividerSegment {
	boundary: number;
	colStart: number;
	colEnd: number;
}

function colDividerSegments(areas: string[][]): ColDividerSegment[] {
	const out: ColDividerSegment[] = [];
	const cols = areas[0].length;
	const rows = areas.length;
	for (let i = 0; i < cols - 1; i++) {
		let segStart = -1;
		for (let j = 0; j < rows; j++) {
			const distinct = areas[j][i] !== areas[j][i + 1];
			if (distinct && segStart === -1) {
				segStart = j;
			}
			if (!distinct && segStart !== -1) {
				out.push({ boundary: i, rowStart: segStart, rowEnd: j - 1 });
				segStart = -1;
			}
		}
		if (segStart !== -1) {
			out.push({ boundary: i, rowStart: segStart, rowEnd: rows - 1 });
		}
	}
	return out;
}

function rowDividerSegments(areas: string[][]): RowDividerSegment[] {
	const out: RowDividerSegment[] = [];
	const rows = areas.length;
	const cols = areas[0].length;
	for (let j = 0; j < rows - 1; j++) {
		let segStart = -1;
		for (let c = 0; c < cols; c++) {
			const distinct = areas[j][c] !== areas[j + 1][c];
			if (distinct && segStart === -1) {
				segStart = c;
			}
			if (!distinct && segStart !== -1) {
				out.push({ boundary: j, colStart: segStart, colEnd: c - 1 });
				segStart = -1;
			}
		}
		if (segStart !== -1) {
			out.push({ boundary: j, colStart: segStart, colEnd: cols - 1 });
		}
	}
	return out;
}

function cumPct(ratios: number[], upToExclusive: number): number {
	const total = sumArr(ratios);
	if (total === 0) {
		return 0;
	}
	const cum = ratios.slice(0, upToExclusive).reduce((s, x) => s + x, 0);
	return (cum / total) * 100;
}

function buildTemplate(ratios: number[]): string {
	return ratios.map((r) => `minmax(0, ${r}fr)`).join(" ");
}

function buildAreas(areas: string[][]): string {
	return areas.map((row) => `"${row.join(" ")}"`).join(" ");
}

function normalizeRatios(ratios: number[] | undefined, expectedLen: number): number[] {
	if (ratios && ratios.length === expectedLen && ratios.every((r) => Number.isFinite(r) && r > 0)) {
		return ratios;
	}
	return Array(expectedLen).fill(1);
}

interface Props {
	group: PaneGroup | null;
	sessions: ClaudeSession[];
	focusedIdx: number;
	hoveredIdx?: number | null;
	onFocus: (idx: number) => void;
	onRemoveFromSlot: (idx: number) => void;
	dndActive: boolean;
	activityMap: Map<string, ActivityState>;
	unreadSessions: Set<string>;
	configDir?: string;
	reloadVersions?: Record<string, number>;
	onUpdateGroup?: (groupId: string, updater: (g: PaneGroup) => PaneGroup) => void;
}

export function GridLayout({
	group,
	sessions,
	focusedIdx,
	hoveredIdx,
	onFocus,
	onRemoveFromSlot,
	dndActive,
	activityMap,
	unreadSessions,
	configDir,
	reloadVersions,
	onUpdateGroup,
}: Props) {
	const lastKnown = useRef<Map<string, ClaudeSession>>(new Map());
	// Prune lastKnown to ids that are still in this group's slots so the cache
	// can't grow without bound over long sessions with frequent group churn.
	useEffect(() => {
		if (!group) {
			lastKnown.current.clear();
			return;
		}
		const live = new Set(group.slots.filter((s): s is string => s !== null));
		for (const key of lastKnown.current.keys()) {
			if (!live.has(key)) {
				lastKnown.current.delete(key);
			}
		}
	}, [group]);
	const containerRef = useRef<HTMLDivElement>(null);
	const [draftRatios, setDraftRatios] = useState<{ col: number[]; row: number[] } | null>(null);
	const draftRef = useRef<{ col: number[]; row: number[] } | null>(null);

	const def = group ? LAYOUT_DEFS[group.layout] : null;
	const colRatios = useMemo(
		() => (def ? (draftRatios?.col ?? normalizeRatios(group?.colRatios, def.cols)) : []),
		[def, draftRatios, group?.colRatios],
	);
	const rowRatios = useMemo(
		() => (def ? (draftRatios?.row ?? normalizeRatios(group?.rowRatios, def.rows)) : []),
		[def, draftRatios, group?.rowRatios],
	);
	const colSegments = useMemo(() => (def ? colDividerSegments(def.areas) : []), [def]);
	const rowSegments = useMemo(() => (def ? rowDividerSegments(def.areas) : []), [def]);

	// Reset draft when group or layout changes
	// biome-ignore lint/correctness/useExhaustiveDependencies: intentional — reset only on group/layout change
	useEffect(() => {
		setDraftRatios(null);
		draftRef.current = null;
	}, [group?.id, group?.layout]);

	const dragRef = useRef<{
		axis: "col" | "row";
		index: number;
		startRatios: number[];
		otherRatios: number[];
		startCoord: number;
	} | null>(null);

	const onDragMove = useCallback((ev: MouseEvent) => {
		const s = dragRef.current;
		if (!s || !containerRef.current) {
			return;
		}
		const rect = containerRef.current.getBoundingClientRect();
		const dim = s.axis === "col" ? rect.width : rect.height;
		if (dim <= 0) {
			return;
		}
		const delta = (s.axis === "col" ? ev.clientX : ev.clientY) - s.startCoord;
		const total = sumArr(s.startRatios);
		const fracDelta = (delta / dim) * total;
		const min = total * MIN_FRACTION;
		let a = s.startRatios[s.index] + fracDelta;
		let b = s.startRatios[s.index + 1] - fracDelta;
		if (a < min) {
			b -= min - a;
			a = min;
		}
		if (b < min) {
			a -= min - b;
			b = min;
		}
		const next = [...s.startRatios];
		next[s.index] = a;
		next[s.index + 1] = b;
		const updated =
			s.axis === "col" ? { col: next, row: s.otherRatios } : { col: s.otherRatios, row: next };
		draftRef.current = updated;
		setDraftRatios(updated);
	}, []);

	const onDragEnd = useCallback(() => {
		const final = draftRef.current;
		draftRef.current = null;
		dragRef.current = null;
		if (final && onUpdateGroup && group) {
			onUpdateGroup(group.id, (g) => ({
				...g,
				colRatios: final.col,
				rowRatios: final.row,
			}));
		}
		setDraftRatios(null);
	}, [onUpdateGroup, group]);

	const startColDrag = usePointerDrag({
		cursor: "col-resize",
		bodyClass: "resizing-pane",
		onMove: onDragMove,
		onEnd: onDragEnd,
	});
	const startRowDrag = usePointerDrag({
		cursor: "row-resize",
		bodyClass: "resizing-pane",
		onMove: onDragMove,
		onEnd: onDragEnd,
	});

	const startDrag = (axis: "col" | "row", index: number, e: React.MouseEvent) => {
		if (!onUpdateGroup || !group || !def) {
			return;
		}
		e.stopPropagation();
		const startRatios = axis === "col" ? [...colRatios] : [...rowRatios];
		const otherRatios = axis === "col" ? [...rowRatios] : [...colRatios];
		const startCoord = axis === "col" ? e.clientX : e.clientY;
		dragRef.current = { axis, index, startRatios, otherRatios, startCoord };
		(axis === "col" ? startColDrag : startRowDrag)(e);
	};

	const resetAxis = (axis: "col" | "row") => {
		if (!onUpdateGroup || !group || !def) {
			return;
		}
		const equal = Array(axis === "col" ? def.cols : def.rows).fill(1);
		onUpdateGroup(group.id, (g) =>
			axis === "col" ? { ...g, colRatios: equal } : { ...g, rowRatios: equal },
		);
		setDraftRatios(null);
		draftRef.current = null;
	};

	/**
	 * Keyboard nudge for pane resize separators (WCAG 2.1.1). Arrow keys shift
	 * the boundary by `step` of total ratio, clamped to `MIN_FRACTION`. Home
	 * resets the axis to equal ratios.
	 */
	const nudgeDivider = (axis: "col" | "row", index: number, step: number) => {
		if (!onUpdateGroup || !group || !def) {
			return;
		}
		const startRatios = axis === "col" ? colRatios : rowRatios;
		const total = sumArr(startRatios);
		const min = total * MIN_FRACTION;
		let a = startRatios[index] + step * total;
		let b = startRatios[index + 1] - step * total;
		if (a < min) {
			b -= min - a;
			a = min;
		}
		if (b < min) {
			a -= min - b;
			b = min;
		}
		const next = [...startRatios];
		next[index] = a;
		next[index + 1] = b;
		onUpdateGroup(group.id, (g) =>
			axis === "col" ? { ...g, colRatios: next } : { ...g, rowRatios: next },
		);
	};

	const onDividerKey = (
		e: React.KeyboardEvent<HTMLDivElement>,
		axis: "col" | "row",
		index: number,
	) => {
		const STEP = 0.05;
		const positive = axis === "col" ? "ArrowRight" : "ArrowDown";
		const negative = axis === "col" ? "ArrowLeft" : "ArrowUp";
		if (e.key === positive) {
			e.preventDefault();
			nudgeDivider(axis, index, STEP);
		} else if (e.key === negative) {
			e.preventDefault();
			nudgeDivider(axis, index, -STEP);
		} else if (e.key === "Home") {
			e.preventDefault();
			resetAxis(axis);
		}
	};

	if (!group) {
		return (
			<div
				data-tauri-drag-region
				style={{
					flex: 1,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					gap: 8,
					color: "var(--text-very-muted)",
				}}
			>
				<div aria-hidden="true" style={{ fontSize: 32, pointerEvents: "none" }}>
					◆
				</div>
				<div style={{ fontSize: 13, pointerEvents: "none" }}>No group selected</div>
				<div style={{ fontSize: 11, pointerEvents: "none" }}>Create a group in the sidebar</div>
			</div>
		);
	}

	const multiPane = group.slots.length > 1;
	const layoutDef = def!;

	return (
		<section
			ref={containerRef}
			aria-label={`Pane grid — ${group.layout} layout`}
			style={{
				flex: 1,
				display: "grid",
				gridTemplateColumns: buildTemplate(colRatios),
				gridTemplateRows: buildTemplate(rowRatios),
				gridTemplateAreas: buildAreas(layoutDef.areas),
				gap: 4,
				padding: 4,
				overflow: "hidden",
				background: "var(--border)",
				position: "relative",
			}}
		>
			{group.slots.map((sessionId, idx) => {
				const isFocused = idx === focusedIdx && multiPane;
				const isHovered = idx === hoveredIdx && multiPane && !(isFocused && sessionId);

				if (!sessionId) {
					return (
						<div
							key={`slot-${idx}`}
							role="button"
							tabIndex={0}
							aria-label={`Empty pane slot ${idx + 1}`}
							data-drop="grid-slot"
							data-grid-idx={idx}
							style={{
								gridArea: AREA_NAMES[idx],
								background: "var(--bg-main)",
								borderRadius: 6,
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								justifyContent: "center",
								gap: 6,
								color: "var(--text-very-muted)",
								transition: "background 0.1s",
								position: "relative",
							}}
							onMouseDown={() => onFocus(idx)}
							onKeyDown={(e) => {
								if (e.key === "Enter" || e.key === " ") {
									e.preventDefault();
									onFocus(idx);
								}
							}}
						>
							{isHovered && (
								<div
									style={{
										position: "absolute",
										inset: 0,
										border: "2px solid var(--accent)",
										borderRadius: 6,
										zIndex: 5,
										pointerEvents: "none",
										opacity: 0.4,
									}}
								/>
							)}
							<div
								style={{
									fontSize: 24,
									color: "var(--text-muted)",
									pointerEvents: "none",
								}}
							>
								+
							</div>
							<div
								style={{
									fontSize: 11,
									color: "var(--text-muted)",
									pointerEvents: "none",
								}}
							>
								Drop session here
							</div>
						</div>
					);
				}

				const found = sessions.find((s) => s.session_id === sessionId) ?? null;
				if (found) {
					lastKnown.current.set(sessionId, found);
				}
				const session = found ?? lastKnown.current.get(sessionId) ?? null;

				const isComputing = activityMap.get(sessionId) === "computing";

				return (
					<div
						key={sessionId}
						role="group"
						style={{
							gridArea: AREA_NAMES[idx],
							position: "relative",
						}}
						onMouseDown={() => onFocus(idx)}
					>
						{isComputing && <div className="computing-border" />}
						<div
							style={{
								position: "relative",
								overflow: "hidden",
								background: "var(--bg-main)",
								borderRadius: 6,
								height: "100%",
							}}
						>
							{(isFocused || isHovered) && (
								<div
									style={{
										position: "absolute",
										inset: 0,
										border: `2px solid var(--accent)`,
										borderRadius: 6,
										zIndex: 5,
										pointerEvents: "none",
										opacity: isHovered ? 0.4 : 1,
									}}
								/>
							)}
							<MainPane
								session={session}
								gridSlotIdx={multiPane ? idx : undefined}
								onGridClose={multiPane ? () => onRemoveFromSlot(idx) : undefined}
								activityMap={activityMap}
								unreadSessions={unreadSessions}
								focused={idx === focusedIdx}
								configDir={configDir}
								reloadVersion={session ? (reloadVersions?.[session.session_id] ?? 0) : 0}
							/>
							{/* Overlay: sits above xterm canvas so pointer-based DnD can detect grid slots.
                Only rendered while a drag is in progress to avoid blocking terminal interaction. */}
							{dndActive && (
								<div
									data-drop="grid-slot"
									data-grid-idx={idx}
									style={{
										position: "absolute",
										inset: 0,
										zIndex: 10,
										background: "transparent",
									}}
								/>
							)}
						</div>
					</div>
				);
			})}
			{onUpdateGroup &&
				colSegments.map((seg, idx) => {
					const leftPct = cumPct(colRatios, seg.boundary + 1);
					const topPct = cumPct(rowRatios, seg.rowStart);
					const bottomPct = cumPct(rowRatios, seg.rowEnd + 1);
					return (
						<div
							key={`col-div-${seg.boundary}-${idx}`}
							role="separator"
							aria-label={`Resize columns ${seg.boundary + 1} and ${seg.boundary + 2}`}
							aria-orientation="vertical"
							aria-valuenow={Math.round(leftPct)}
							aria-valuemin={0}
							aria-valuemax={100}
							tabIndex={0}
							onMouseDown={(e) => startDrag("col", seg.boundary, e)}
							onDoubleClick={() => resetAxis("col")}
							onKeyDown={(e) => onDividerKey(e, "col", seg.boundary)}
							style={{
								position: "absolute",
								top: `${topPct}%`,
								height: `${bottomPct - topPct}%`,
								left: `calc(${leftPct}% - 4px)`,
								width: 8,
								background: "transparent",
								border: "none",
								padding: 0,
								cursor: "col-resize",
								zIndex: 15,
								touchAction: "none",
							}}
						/>
					);
				})}
			{onUpdateGroup &&
				rowSegments.map((seg, idx) => {
					const topPct = cumPct(rowRatios, seg.boundary + 1);
					const leftPct = cumPct(colRatios, seg.colStart);
					const rightPct = cumPct(colRatios, seg.colEnd + 1);
					return (
						<div
							key={`row-div-${seg.boundary}-${idx}`}
							role="separator"
							aria-label={`Resize rows ${seg.boundary + 1} and ${seg.boundary + 2}`}
							aria-orientation="horizontal"
							aria-valuenow={Math.round(topPct)}
							aria-valuemin={0}
							aria-valuemax={100}
							tabIndex={0}
							onMouseDown={(e) => startDrag("row", seg.boundary, e)}
							onDoubleClick={() => resetAxis("row")}
							onKeyDown={(e) => onDividerKey(e, "row", seg.boundary)}
							style={{
								position: "absolute",
								left: `${leftPct}%`,
								width: `${rightPct - leftPct}%`,
								top: `calc(${topPct}% - 4px)`,
								height: 8,
								background: "transparent",
								border: "none",
								padding: 0,
								cursor: "row-resize",
								zIndex: 15,
								touchAction: "none",
							}}
						/>
					);
				})}
		</section>
	);
}
