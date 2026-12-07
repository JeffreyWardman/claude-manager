# Claude Manager

## Architecture

Tauri 2 desktop app: Rust backend + React/TypeScript frontend.

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, xterm.js for terminal rendering
- **Backend**: Rust with Tauri 2, portable-pty for PTY management
- **State**: localStorage for UI state (groups, layouts, preferences). No database.
- **Sessions**: Discovered from `~/.claude/sessions/*.json` (pid files) and `~/.claude/projects/*/*.jsonl` (conversation files)
- **App data dir**: `~/.config/claude-manager/` (`utils::manager_config_dir()`) — always resolve
  paths through it, never hardcode
  - `metadata.json` for display names, archive state, pending renames
  - `locks/{id}.lock` prevents two windows resuming the same session
  - `profiles.json`, `themes/`
- **Search index**: per profile, `<profile config dir>/manager/search-index.json`

## Key files

```
src/App.tsx                  Main app shell, keyboard shortcuts, state orchestration
src/components/Sidebar.tsx   Session list, groups, search, filters, context menus
src/components/GridLayout.tsx Pane grid with CSS grid templates
src/components/MainPane.tsx  Session header + terminal panes (claude/shell/split)
src/components/TerminalPane.tsx xterm.js terminal with PTY connection
src/components/Settings.tsx  Settings modal (preferences, themes, hotkeys, guide, about)
src/components/StatusDot.tsx Activity indicator (computing/unread/waiting/active/offline)
src/sidebarUtils.ts         Sorting, grouping, search, ignore pattern logic (pure functions)
src/groupOps.ts             Group slot operations (drop, swap, add, remove — pure functions)
src/hooks/usePtyActivity.ts PTY activity tracking (computing/waiting state machine)
src/hooks/useSessions.ts    Session polling from backend
src/themes.ts               20+ built-in theme definitions
src/useDragDrop.ts          Pointer-based drag-and-drop (no HTML5 DnD — broken in WKWebView)
src-tauri/src/pty_manager.rs PTY lifecycle, lockfiles, session-changed events
src-tauri/src/sessions.rs   Session discovery from Claude Code files
src-tauri/src/commands.rs    Tauri IPC commands (themes, windows, sound)
src-tauri/src/metadata.rs   Local metadata store (rename, archive, delete)
src-tauri/src/shell_env.rs  Resolves login-shell PATH so `claude` is found when launched from Finder
```

## Activity detection & dock badge

Session activity is tracked via Claude Code hooks and PTY events. This system has been
through multiple iterations — do not simplify without understanding the full state machine.
Full details in `docs/activity-detection.md`.

### New session creation

`handleNewSession` spawns a PTY with a temporary ID (`new-{timestamp}`), renders it
immediately via `TerminalPane`, then rekeys to the real session UUID once the backend
discovers the JSONL file. The `pendingPty` state tracks the temp ID, cwd, and a snapshot
of existing session IDs (used to match the new session by cwd basename exclusion).
The rekey effect polls at 200ms until discovery, then calls `pty_rekey` which atomically
updates the reader thread's event prefix via a shared `Arc<Mutex<String>>`.

### State machine (`usePtyActivity.ts`) — XState

Each session gets an independent XState actor. The machine has 5 states:

```
idle ──PROMPT──→ computing ──STOP(no agents)──→ draining ──1.5s──→ waiting
                     │                                                │
                     ├──STOP(agents>0)──→ agentWait                   │
                     │                      │                         │
                     ├──60s idle──→ waiting  ├──AGENT_DONE(count=0)──→ draining
                     │                      ├──PTY_DATA/STOP (reenter)│
                     └──PTY_DATA──→ computing (reenter, resets timer)  │
                                                                      │
waiting ──PROMPT──→ computing                                         │
    * ──EXIT──→ idle                                                  │
```

Key design decisions:
- `draining` state: after a non-agent Stop, PTY_DATA is IGNORED (no transition).
  This prevents streaming output from re-entering computing and fighting the timer.
- `agentWait` state: tracks running agent count via PreToolUse(Agent/Task) increments
  and SubagentStop decrements. Only transitions to draining when count reaches 0.
  PTY_DATA and STOP reenter (no-op, keeps state alive).
- `computing` reenter on PTY_DATA: resets the idle timeout timer.
- `hasRunningAgents` guard: checked via a mutable Map<id, count> outside the machine.
- Agent count is cleared on EXIT to prevent stale counts affecting future sessions.

The `toActivityState` mapper collapses internal states for the UI:
- computing, draining, agentWait → "computing" (snake border)
- waiting → "waiting" (green dot)
- idle → null (no entry in activityMap)

### Cleanup effect (`App.tsx`)

Removes stale session IDs from group slots when the session list changes. Builds a
valid ID set from discovered sessions + pending PTY temp ID, then nulls slots with
unknown IDs. Protects against archived/deleted sessions lingering in groups.

Grouped sessions must never be pruned just for being offline or old. Two guards:
- `useSessions` sends grouped IDs (read from storage for the requested profile) as
  `keepIds`; the backend exempts them from the `maxSessions` cap. Without this, older
  offline sessions fall off the list and get pruned.
- `liveSessions` exempts grouped IDs from ignore/hide-stale/hide-old filters, else the
  pane renders empty.

### Unread tracking (`App.tsx`)

A session becomes "unread" when it transitions computing→waiting AND:
- It is not the currently selected session, OR
- The window is not focused (`windowFocusedRef.current === false`)

The second condition is critical — without it, the focused session never becomes
unread when the user Cmd+Tabs away, so the dock badge never shows.

### Dock badge (`App.tsx` + `commands.rs`)

- Uses macOS Cocoa API via `objc2` crate (`NSDockTile.setBadgeLabel`)
- Must run on main thread (`app.run_on_main_thread`)
- Window focus tracked via Tauri's `onFocusChanged` (not DOM focus/blur — those
  fire on webview-internal focus changes, causing visual glitches)
- On focus regained: badge cleared AND selected session marked as read
- `unreadCountRef` (not state) used in focus handler to avoid re-renders

### Computing border animation (`index.css`)

Uses conic-gradient rotation on a real `<div>` element (not `::before`).
The mask-composite CSS technique does NOT work in Tauri's WKWebView.
Instead, the gradient div extends 4px outside the pane (`inset: -4px`,
`border-radius: 10px`) and the inner pane's solid background covers
the center. The `@property --cm-angle` must use the `--cm-` prefix
to avoid collision with Tailwind v4's `@property` fallback layer.

## Code style — TypeScript

- All `if` statements must use curly braces, even single-line
- Biome handles formatting (tabs, double quotes, 100 char width) and linting
- Run `bunx biome check --write` to format
- Pure logic belongs in `sidebarUtils.ts` or `groupOps.ts`, not in components
- Tailwind utility classes for layout (flex, grid, padding, etc.); inline styles for dynamic/theme values
- index.css for global/keyframe rules only
- No `any` types. Prefer `unknown` and narrow.
- Tests go next to source files (`foo.test.ts` alongside `foo.ts`)

## Code style — Rust

- `cargo fmt` with rustfmt.toml (edition 2021, 4 spaces, 100 width)
- `cargo clippy` should pass (warnings acceptable for `too_many_arguments` on Tauri commands)
- Tauri commands are the IPC boundary — validate inputs there, trust internal code
- PTY operations spawn threads; use `Arc<Mutex<>>` for shared state

## Testing

- `bun run test` — vitest, 260+ frontend tests
- `bun run test:coverage` — same, enforcing 95% thresholds (stmts/funcs/lines/branches)
  on the modules listed in `vitest.config.ts`'s `coverage.include`
- `bun run test:rust` — cargo test, 130+ pure-Rust tests (parsers, validators,
  formatters, json persistence, http hook server, search index)
- Coverage target: **95% min** on all source. The `coverage.include` list is
  the current tested surface — it should grow each round until it matches
  `src/**/*.{ts,tsx}`. React components, hooks, and `App.tsx` still need
  React Testing Library tests — tracked as follow-up work.
- Add tests when adding new code — both `*.test.ts` next to TS sources and
  `#[cfg(test)] mod tests` in each Rust module.

## Linting

- `bun run check` — runs full CI pipeline: `tsc`, `biome check`, `vitest --coverage`,
  `cargo fmt --check`, `cargo clippy`, `cargo test`
- `bun run fmt` — auto-format both frontend (biome) and backend (rustfmt)
- `bun run clippy` — run clippy standalone
- Frontend: `bunx biome check` (0 errors, 0 warnings)
- Backend: `cargo fmt -- --check && cargo clippy -D warnings && cargo test`
- CI runs on all PRs and must pass before merge

## Documentation

Always update all three doc surfaces when changing user-facing features:
1. `README.md` — usage section
2. `Settings > Guide` tab — in-app docs (`src/components/Settings.tsx`)
3. `CONTRIBUTING.md` — if it affects dev workflow

Audit docs go in `docs/audits/`.

## Accessibility

WCAG 2.2 AA compliant (5 audit rounds, all passing). Key patterns:
- All modals: `role="dialog"`, `aria-modal`, focus traps
- All icon buttons: `aria-label`
- All collapse buttons: `aria-expanded`
- Status dots: `role="status"`, `aria-label`
- `prefers-reduced-motion` disables animations
- Global `*:focus-visible` outline
- Color contrast meets 4.5:1 on all text

## CI/CD

- `.github/workflows/ci.yml` — runs on PRs: biome, tsc, vitest, rustfmt, clippy
- `.github/workflows/release.yml` — manual dispatch: commitizen bump, Tauri build (macOS + Linux + Windows), GitHub Release
- Commits must follow [Conventional Commits](https://www.conventionalcommits.org/) for version bumps

## Capabilities (Tauri permissions)

`src-tauri/capabilities/default.json` — applies to `main*` windows:
- Window: start-dragging, minimize, create
- FS: read text/dir, exists
- Dialog: open
- Shell: execute (for `afplay`/`paplay` sound playback)

Add new permissions here when adding Tauri plugin features.
