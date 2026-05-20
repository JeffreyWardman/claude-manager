import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { createActor, createMachine } from "xstate";

export type ActivityState = "computing" | "waiting";

const STOP_CONFIRM_MS = 1_500;
const IDLE_FALLBACK_MS = 60_000;

// State machine for a single session's activity.
//
// idle       → computing     on PROMPT
// computing  → draining      on STOP (no running agents)
// computing  → agentWait     on STOP (agents still running)
// computing  → waiting       after 60s idle (no PTY output or hooks)
// draining   → waiting       after 1.5s
// agentWait  → draining      on AGENT_DONE (last agent completed)
// agentWait  → computing     on PTY_DATA (agents producing output)
// waiting    → computing     on PROMPT
// *          → idle          on EXIT
//
const sessionMachine = createMachine({
	id: "session",
	initial: "idle",
	states: {
		idle: {
			on: {
				PROMPT: "computing",
			},
		},
		computing: {
			after: {
				IDLE_TIMEOUT: "waiting",
			},
			on: {
				STOP: [{ guard: "hasRunningAgents", target: "agentWait" }, { target: "draining" }],
				PTY_DATA: { target: "computing", reenter: true },
				EXIT: "idle",
			},
		},
		draining: {
			after: {
				DRAIN_TIMEOUT: "waiting",
			},
			on: {
				PROMPT: "computing",
				EXIT: "idle",
			},
		},
		agentWait: {
			on: {
				AGENT_DONE: "draining",
				PTY_DATA: { target: "agentWait", reenter: true },
				STOP: { target: "agentWait", reenter: true },
				PROMPT: "computing",
				EXIT: "idle",
			},
		},
		waiting: {
			on: {
				PROMPT: "computing",
				EXIT: "idle",
			},
		},
	},
});

const delays = {
	IDLE_TIMEOUT: IDLE_FALLBACK_MS,
	DRAIN_TIMEOUT: STOP_CONFIRM_MS,
};

interface ActorHandle {
	actor: ReturnType<typeof createActor>;
	cleanup: () => void;
}

function toActivityState(xstateValue: string): ActivityState | null {
	if (xstateValue === "computing" || xstateValue === "draining" || xstateValue === "agentWait") {
		return "computing";
	}
	if (xstateValue === "waiting") {
		return "waiting";
	}
	return null;
}

export function usePtyActivity(
	sessionIds: string[],
	onInput?: (sessionId: string) => void,
	onExit?: (sessionId: string) => void,
): { activityMap: Map<string, ActivityState>; alivePtys: Set<string> } {
	const [activityMap, setActivityMap] = useState<Map<string, ActivityState>>(new Map());
	const [alivePtys, setAlivePtys] = useState<Set<string>>(new Set());
	const idsKey = sessionIds.slice().sort().join(",");
	const onInputRef = useRef(onInput);
	onInputRef.current = onInput;
	const onExitRef = useRef(onExit);
	onExitRef.current = onExit;

	// Actors and their per-session running-agent counts persist across renders
	// so that adding/removing a session does NOT reset the machine state of
	// already-tracked sessions (which would briefly clear sidebar indicators
	// for sessions mid-response). We diff `sessionIds` against the live map
	// each time and only start/stop actors at the boundary.
	const actorsRef = useRef<Map<string, ActorHandle>>(new Map());
	const agentCountRef = useRef<Map<string, number>>(new Map());

	// biome-ignore lint/correctness/useExhaustiveDependencies: idsKey is intentionally the only dep to avoid re-subscribing on every render
	useEffect(() => {
		const idSet = new Set(sessionIds);
		const existing = actorsRef.current;

		// Stop and discard actors whose id is no longer tracked.
		for (const id of [...existing.keys()]) {
			if (!idSet.has(id)) {
				existing.get(id)?.cleanup();
				existing.delete(id);
				agentCountRef.current.delete(id);
			}
		}
		setActivityMap((m) => {
			let changed = false;
			const next = new Map(m);
			for (const k of next.keys()) {
				if (!idSet.has(k)) {
					next.delete(k);
					changed = true;
				}
			}
			return changed ? next : m;
		});
		setAlivePtys((s) => {
			let changed = false;
			const next = new Set(s);
			for (const k of next) {
				if (!idSet.has(k)) {
					next.delete(k);
					changed = true;
				}
			}
			return changed ? next : s;
		});

		// Start an actor for each id that wasn't already running.
		for (const id of sessionIds) {
			if (existing.has(id)) {
				continue;
			}
			const handle = startActorForSession({
				id,
				agentCount: agentCountRef.current,
				setActivityMap,
				setAlivePtys,
				onInputRef,
				onExitRef,
			});
			existing.set(id, handle);
		}
	}, [idsKey]);

	// Stop every actor on unmount.
	useEffect(() => {
		const map = actorsRef.current;
		return () => {
			for (const handle of map.values()) {
				handle.cleanup();
			}
			map.clear();
			agentCountRef.current.clear();
		};
	}, []);

	return { activityMap, alivePtys };
}

interface StartActorOptions {
	id: string;
	agentCount: Map<string, number>;
	setActivityMap: React.Dispatch<React.SetStateAction<Map<string, ActivityState>>>;
	setAlivePtys: React.Dispatch<React.SetStateAction<Set<string>>>;
	onInputRef: React.RefObject<((sessionId: string) => void) | undefined>;
	onExitRef: React.RefObject<((sessionId: string) => void) | undefined>;
}

function startActorForSession({
	id,
	agentCount,
	setActivityMap,
	setAlivePtys,
	onInputRef,
	onExitRef,
}: StartActorOptions): ActorHandle {
	const actor = createActor(
		sessionMachine.provide({
			delays,
			guards: {
				hasRunningAgents: () => (agentCount.get(id) ?? 0) > 0,
			},
		}),
	);
	actor.subscribe((snapshot) => {
		const activity = toActivityState(snapshot.value as string);
		setActivityMap((m) => {
			const prev = m.get(id);
			if (activity === null) {
				if (!m.has(id)) {
					return m;
				}
				const next = new Map(m);
				next.delete(id);
				return next;
			}
			if (prev === activity) {
				return m;
			}
			return new Map(m).set(id, activity);
		});
	});
	actor.start();

	const unlisteners: (() => void)[] = [];
	let cancelled = false;
	const trackUnlisten = (p: Promise<() => void>): void => {
		p.then((fn) => {
			if (cancelled) {
				fn();
			} else {
				unlisteners.push(fn);
			}
		}).catch(console.error);
	};

	trackUnlisten(
		listen<void>(`hook-computing-${id}`, () => {
			actor.send({ type: "PROMPT" });
			onInputRef.current?.(id);
		}),
	);
	trackUnlisten(
		listen<void>(`hook-agentlaunched-${id}`, () => {
			agentCount.set(id, (agentCount.get(id) ?? 0) + 1);
		}),
	);
	trackUnlisten(
		listen<void>(`hook-agentdone-${id}`, () => {
			const count = Math.max(0, (agentCount.get(id) ?? 0) - 1);
			agentCount.set(id, count);
			if (count === 0) {
				actor.send({ type: "AGENT_DONE" });
			}
		}),
	);
	trackUnlisten(
		listen<void>(`hook-stop-${id}`, () => {
			actor.send({ type: "STOP" });
		}),
	);
	trackUnlisten(
		listen<string>(`pty-data-${id}`, () => {
			setAlivePtys((s) => {
				if (s.has(id)) {
					return s;
				}
				return new Set(s).add(id);
			});
			actor.send({ type: "PTY_DATA" });
		}),
	);
	trackUnlisten(
		listen<void>(`pty-exit-${id}`, () => {
			agentCount.delete(id);
			actor.send({ type: "EXIT" });
			setAlivePtys((s) => {
				if (!s.has(id)) {
					return s;
				}
				const next = new Set(s);
				next.delete(id);
				return next;
			});
			onExitRef.current?.(id);
		}),
	);

	return {
		actor,
		cleanup: () => {
			cancelled = true;
			for (const fn of unlisteners) {
				fn();
			}
			actor.stop();
		},
	};
}
