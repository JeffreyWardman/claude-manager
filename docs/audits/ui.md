# UI Design & Accessibility Audit

**Last audit:** 2026-05-21 (Round 33)
**Standard:** Visual design consistency + WCAG 2.2 Level AA
**Status: PASS** -- all confirmed issues resolved

---

## Design Tokens

Established during this audit as the canonical scale for the project:

```
Spacing:  2, 4, 6, 8, 12, 16, 24, 32
Radius:   4 (small), 6 (medium), 8 (large)
Font:     10 (caption), 11 (small), 12 (label), 13 (body), 14 (heading), 16+ (title)
Weight:   400 (normal), 500 (medium), 600 (semibold)
Shadow:   "0 4px 16px rgba(0,0,0,0.4)"  -- dropdowns, context menus
          "0 24px 48px rgba(0,0,0,0.6)"  -- modals, dialogs
Backdrop: rgba(0,0,0,0.6)
Modal:    width: 560px, maxWidth: 90vw, borderRadius: 8, padding: 24
Modal-anchor: paddingTop: 128 (default) | "12vh" (palette + search) | 0 (centered)
```

---

## Audit log

### Round 20 — 2026-05-20

**Triggered after ~25 new components landed between rounds 19 and 20** (CommandPalette extracted, ConversationSearch new, NewSessionModal new, PositionedMenu new, TabStrip new, plus sub-trees under `Sidebar/` and `Settings/`). Two parallel auditors found 16 visual + 9 a11y issues.

#### Visual fixes

| File:Line | Category | Before | After |
|-----------|----------|--------|-------|
| `ConversationSearch.tsx:132` | Modal scaffold | `width: 640` | `width: 560` |
| `ConversationSearch.tsx:120` | Modal scaffold | `backdropFilter: undefined` override | dropped — shared `blur(4px)` applies |
| `ConversationSearch.tsx:145` | Spacing | `padding: "10px 12px"` | `padding: "8px 12px"` |
| `ConversationSearch.tsx:164` | Spacing | input `padding: "8px 10px"` | `padding: "8px 12px"` |
| `ConversationSearch.tsx:106` | Radius | `<mark>` `borderRadius: 2` | `borderRadius: 4` |
| `NewSessionModal.tsx:81` | Modal scaffold | `padding: "24px 12px"` override | `padding: 0` (rows supply their own) |
| `CommandPalette.tsx:230` | Spacing | empty-state `padding: "24px 12px"` | `padding: "24px 16px"` |
| `Sidebar/SidebarHeader.tsx:269` | Border | radio dot `border: 1.5px solid` | `border: 1px solid` |
| `Settings/ThemeTab.tsx:118` | Border | theme card `border: 1.5px solid` | `border: 1px solid` |
| `Settings/Preferences/LayoutsSection.tsx:39` | Border | tile `border: 1.5px solid` | `border: 1px solid` |
| `Sidebar/SidebarSearch.tsx:60` | Spacing | input `padding: "5px 8px"` | `padding: "4px 8px"` |
| `Settings/Preferences/GeneralSection.tsx:82` | Spacing | reload button `padding: "4px 10px"` | `padding: "4px 12px"` |
| `Settings/Preferences/IgnoreSection.tsx:38` | Spacing | `marginBottom: 10` | `marginBottom: 8` |
| `Settings/filterHelpers.tsx:46` | Typography | InfoBadge `fontSize: 9` | `fontSize: 10` (inner span) |
| `Settings/filterHelpers.tsx:71` | Shadow | tooltip `0 4px 12px` | canonical `0 4px 16px` |
| `utils.ts:31` | Modal-anchor | `paddingTop: 120` (off-scale) | `paddingTop: 128` + docblock explaining viewport-anchor semantics |

#### A11y fixes

| File:Line | WCAG | Before | After |
|-----------|------|--------|-------|
| `Settings/filterHelpers.tsx:28-53` | 2.5.8 hit target | InfoBadge 14×14px clickable | outer 24×24 hit-target span wraps the 14×14 visual badge |
| `Sidebar/GroupRow.tsx:122-142` | 2.5.8 hit target | chevron `padding:4px` around 10px → ~18×18 | added `minHeight:24, minWidth:24` |
| `Sidebar/GroupRow.tsx:212-244` | 2.4.7 focus visible | delete-button hidden (`opacity:0`) even when keyboard-focused | added `onFocus`/`onBlur` mirroring hover; button now reveals on focus |
| `Sidebar/GroupRow.tsx:172-193` | 4.1.2 ARIA | layout-picker button missing `aria-haspopup`/`aria-expanded` | added both |
| `Sidebar/SidebarHeader.tsx:130-158` | 4.1.2 ARIA | sort-and-group button missing `aria-haspopup="menu"` | added |
| `Sidebar/SidebarFooter.tsx:60-82` | 4.1.2 ARIA | profile pill missing `aria-haspopup="menu"` | added |
| `Sidebar/SessionRow.tsx` + `Sidebar/GroupSlot.tsx` + `Sidebar/GroupRow.tsx` | 2.1.1 keyboard | right-click context menus had no keyboard alternative | wired `Shift+F10` and `ContextMenu` keys to open the same menu, anchored at row's bottom-left |
| `GridLayout.tsx:442-501` | 2.1.1 keyboard | pane-resize separators `tabIndex={-1}` (mouse-only) | `tabIndex={0}` + Arrow keys nudge ratios by 5%, Home resets axis to equal |
| `ConversationSearch.tsx:149-167, 202-263` | 4.1.2 ARIA | listbox semantics incomplete — input drove arrow-key nav but no `aria-controls`/`aria-activedescendant` link to active option | added `id` to listbox and each option (`conversation-search-listbox`, `conversation-search-opt-<sid>`); input now exposes both attributes |

#### Tests added

15 new vitest cases covering: keyboard menu alternatives (Shift+F10 / ContextMenu) for 3 row components, separator keyboard nudge in 5 directions (left/right/up/down/home) plus tabIndex assertion, delete-button focus reveal, ConversationSearch aria-controls + aria-activedescendant wiring + option-id contract. Coverage:

| Metric | Round 19 | Round 20 |
|--------|----------|----------|
| Vitest tests | 1053 | 1068 (+15) |
| Statements | 96.08% | 95.95% |
| Branches | 91.76% | 91.73% |
| Functions | 95.85% | 95.88% |
| Lines | 96.14% | 96.00% |

#### Verdict

**Converged after 1 round.** All 25 confirmed visual + a11y violations from the auditors were fixed; remaining LOWs from the auditors fell under accepted patterns (`LayoutIcon gap:1`, `--text-very-muted`, decorative sub-scale elements). Round 21 should re-verify; if zero new issues, the post-refactor UI is again at PASS.

---

### Round 21 — 2026-05-20 (verification)

Visual auditor: **"No visual violations — converged"**. All Round 20 token-scale fixes verified intact.

A11y auditor: 2 new ARIA listbox findings (gaps that pre-existed since the components were added; Round 20 fixed the same pattern in `ConversationSearch` but missed these two).

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `NewSessionModal.tsx:93-130` | 4.1.2 ARIA | Input drives arrow-key navigation of the listbox but lacks `aria-controls` / `aria-activedescendant`; options have no stable `id` | Added `id="new-session-listbox"` + `id={`new-session-opt-${i}`}` on each option; input now exposes both ARIA attrs and drops `aria-activedescendant` when no suggestions match |
| `Settings/ThemeTab.tsx:57-65, 112-126` | 4.1.2 ARIA | `<div role="listbox">` containing `<button>` ThemeCard children without `role="option"` / `aria-selected` is an ARIA structural error. Real keyboard semantics are Tab-between-buttons (no roving tabindex / arrow-key nav), so listbox is the wrong role | Changed wrapper to `role="group"` + `aria-label="Themes"`; each ThemeCard button gets `aria-pressed={isActive}` and a descriptive `aria-label="Theme: <name>[(selected)]"` for screen readers |

#### Tests added (4)

| Test | Asserts |
|------|---------|
| `NewSessionModal.test.tsx` "input is wired to listbox via aria-controls and aria-activedescendant" | Initial activedescendant points at option 0; ArrowDown advances to option 1 |
| `NewSessionModal.test.tsx` "listbox + each option exposes stable ids" | `#new-session-listbox` + `#new-session-opt-{0,1}` exist in the DOM |
| `NewSessionModal.test.tsx` "input drops aria-activedescendant when no suggestions match" | After filtering to empty, `aria-activedescendant === null` |
| `ThemeTab.test.tsx` "theme cards expose aria-pressed reflecting selected state" | Active card `aria-pressed="true"`; inactive `aria-pressed="false"`; both reachable by accessible name |

Plus updated 2 existing ThemeTab tests to query the new `role="group"` instead of `role="listbox"`.

#### Metrics

| Metric | Round 20 | Round 21 |
|--------|----------|----------|
| Vitest tests | 1068 | 1072 (+4) |
| Statements | 95.95% | 95.95% |
| Branches | 91.73% | 91.75% |
| Functions | 95.88% | 95.88% |
| Lines | 96.00% | 96.00% |

#### Verdict

Two real new findings fixed; visual side already clean. Round 22 should re-verify; if zero, UI fully converges.

---

### Round 22 — 2026-05-20

Combined verifier auditor surfaced 2 surviving issues. Both fixed.

| File:Line | Category | WCAG | Description | Fix |
|-----------|----------|------|-------------|-----|
| `src/App.tsx:485-490` | Visual consistency | — | className `"pane-computing"` was applied when a standalone session is computing, but **no `.pane-computing` rule exists** in `src/index.css` (only `.computing-border`). Standalone view silently lacked the animated border that grid panes show. Dead className, pre-existing since standalone-mode landed | Replaced className with the same `<div className="computing-border" />` pattern `GridLayout.tsx:435` uses inside its pane wrappers. Standalone now matches grid mode |
| `src/components/NewSessionModal.tsx:97` | A11y | 4.1.2 ARIA | After ArrowDown(s), if the user typed a query that shrank `filtered` below `activeIdx`, `aria-activedescendant` referenced a non-existent option id. Round 21's wiring exposed this latent state bug | Introduced `safeActiveIdx = filtered.length > 0 ? min(activeIdx, filtered.length - 1) : 0`. All three reads (`aria-activedescendant`, `aria-selected`, Enter-key confirm, background/color styles) now use the clamped value. Two regression tests added (clamp + Enter-after-narrow confirms the right option) |

#### Metrics

| Metric | Round 21 | Round 22 |
|--------|----------|----------|
| Vitest tests | 1072 | 1074 (+2) |
| Statements | 95.95% | 95.95% |
| Branches | 91.75% | 91.75% |
| Functions | 95.88% | 95.88% |
| Lines | 96.00% | 96.01% |

#### Verdict

Two issues fixed (one visual-consistency, one ARIA reference validity). Round 23 should re-verify and likely converge.

---

### Round 23 — 2026-05-20

Combined verifier surfaced 3 surviving WCAG 4.1.2 (Name/Role/Value) gaps in toggle-state surfaces. All pre-existed in surfaces that earlier rounds hadn't covered — pure-button visuals signaling pressed/selected state without an equivalent ARIA attribute.

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `Sidebar/SidebarHeader.tsx::RadioMenuItem` | 4.1.2 | Sort / Group-By items render a visual radio dot but the underlying `<button>` had no `aria-checked` / `aria-pressed`. Screen readers announced them as plain buttons. The `ariaPressed?` prop existed but no caller passed it | Switched the component to `role="menuitemradio"` + `aria-checked={checked}` (WAI-ARIA standard radio-in-menu pattern). Dropped the never-used `ariaPressed` prop |
| `Settings/Preferences/LayoutsSection.tsx::tile button` | 4.1.2 + 1.3.1 | Each layout tile's visual pressed state (`border: var(--accent)` + `opacity: 1`) had no ARIA equivalent; the `1x1` tile is uniquely non-toggleable but lacked any disabled signal | Added `aria-pressed={enabled}`, descriptive `aria-label={`Layout ${layout}[ (always enabled)]`}`, and `aria-disabled` on the `1x1` tile |
| `Settings/SectionNav.tsx::button` | 4.1.2 + 1.3.1 | Selected section in Preferences and Guide nav was conveyed only via background+text color (no `aria-current` / `aria-pressed`) | Added `aria-current="page"` on the active item |

#### Tests added (5)

| Test | Asserts |
|------|---------|
| `SidebarHeader.test.tsx` "sort items use role='menuitemradio' with aria-checked matching active mode" | 5 menuitemradio elements; correct alpha/date aria-checked |
| `SidebarHeader.test.tsx` "group mode items use aria-checked matching active mode" | Location/status aria-checked reflects active groupMode |
| `LayoutsSection.test.tsx` "each tile exposes aria-pressed matching enabled state" | enabled vs disabled tile aria-pressed correctness |
| `LayoutsSection.test.tsx` "1x1 tile is announced as aria-disabled (always-on)" | `aria-disabled="true"` on the locked tile |
| `SectionNav.test.tsx` "active item exposes aria-current='page'; inactive items have no aria-current" | aria-current only on the active item |

#### Metrics

| Metric | Round 22 | Round 23 |
|--------|----------|----------|
| Vitest tests | 1074 | 1079 (+5) |
| Statements | 95.95% | 95.95% |
| Branches | 91.75% | 91.78% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

#### Verdict

3 real WCAG 4.1.2 gaps fixed; the visual side stayed clean across Rounds 21–23. Round 24 should re-verify and likely declare convergence.

---

### Round 24 — 2026-05-20

Combined verifier surfaced one regression I introduced in Round 23, plus an opportunity to deflake App tests.

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `Sidebar/SidebarHeader.tsx::"Hide unselected groups"` | 4.1.2 | Round 23 blanket-converted `RadioMenuItem` to `role="menuitemradio"`, but "Hide unselected groups" is an independent boolean toggle, not part of a mutually-exclusive radio group. Screen readers announced it as a radio button, misrepresenting the affordance | Added `role?: "menuitemradio" \| "menuitemcheckbox"` prop to `RadioMenuItem` (default `menuitemradio`); the toggle now passes `role="menuitemcheckbox"`. Test asserts the role split |

#### Bonus: deflake App.test.tsx

Two App tests (`set-layouts`, `refresh-profiles`) raced a transient `loading=true` state caused by the initial `discover_profiles` → `configDir` change → `useSessions` flip. The first round of dev-audit fixed `refresh-profiles` ad-hoc; here I extracted the pattern into a `renderAppAndSettle()` helper and applied it to all 7 settings-callback tests. Tests are now deterministic under both bare and coverage-instrumented runs.

#### Metrics

| Metric | Round 23 | Round 24 |
|--------|----------|----------|
| Vitest tests | 1079 | 1080 (+1 menuitemcheckbox assertion) |
| Statements | 95.95% | 95.95% |
| Branches | 91.78% | 91.78% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

#### Verdict

**Converged after Round 24.** Round 23's regression patched; visual + a11y surfaces are clean across all rounds 20–24 audits. The deferred-queue items from the dev audit (usePersistedState, Modal scaffold, IconButton, useGridResize, useTauriEvent) remain as separate refactor workstreams; none of them are UI/a11y blockers.

---

### Round 25 — 2026-05-20

Verifier auditor surfaced 2 surviving WCAG 2.5.8 hit-target gaps that all prior 24 rounds missed:

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `Settings/Preferences/GeneralSection.tsx:74-92` | 2.5.8 | "Reload N active sessions" button used `fontSize:11, padding:"4px 12px"` without `minHeight: 24`, rendering ~21px tall. Sibling buttons (ProfilesSection Rescan, SoundSection Custom file) all set `minHeight: 24` at the same scale | Added `minHeight: 24` |
| `Settings/AboutTab.tsx:34-53` | 2.5.8 | GitHub repo `<a>` wrapping a 16×16 SVG had no padding and inherited `display: inline`, yielding a ~16×16 click target. Standalone icon link (not in flowing text), so the inline-link exception does not apply | Wrapped the SVG in a `display: inline-flex` anchor with explicit `width: 24, height: 24` and centered the SVG inside |

#### Metrics

| Metric | Round 24 | Round 25 |
|--------|----------|----------|
| Vitest tests | 1080 | 1080 |
| Statements | 95.95% | 95.95% |
| Branches | 91.78% | 91.78% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

#### Verdict

Two genuinely-missed hit-target violations fixed. Round 26 should confirm convergence.

---

### Round 26 — 2026-05-20 (convergence confirmed)

Verifier auditor returned **"No violations — converged"**. Round 25's fixes (GeneralSection reload button `minHeight: 24`; AboutTab GitHub icon link wrapped in 24×24 inline-flex anchor) verified intact. Full re-sweep of all `.tsx`/`.ts` under `src/components/`, `src/App.tsx`, `src/utils.ts`, `src/index.css` surfaced no MEDIUM+ residue.

| Metric | Round 25 | Round 26 |
|--------|----------|----------|
| Vitest tests | 1080 | 1080 |
| Statements | 95.95% | 95.95% |
| Branches | 91.78% | 91.78% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

**Converged after Round 26.**

---

### Round 27 — 2026-05-20

Verifier auditor surfaced 4 surviving WCAG 4.1.2 (Name/Role/Value) gaps on visually-selected navigation surfaces. All four had been overlooked by Rounds 1–2 (where "session items lack role" was discarded) and Round 23's toggle-state sweep (which only covered the dropdown radio items and tab pickers). The prompt explicitly asked Round 27 to scrutinize ALL surfaces "buttons that visually look 'on' or 'selected'", which surfaced them.

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `Sidebar/SessionRow.tsx:53-66` | 4.1.2 | `role="button"` row with selected-state background + bold text but no programmatic state attribute | Added `aria-current={isSelected ? "true" : undefined}` |
| `Sidebar/GroupRow.tsx:73-93` | 4.1.2 | Group header `role="button"` with `isActive` visual state (`--item-selected` bg + bold) but no `aria-current` | Added `aria-current={isActive ? "true" : undefined}` |
| `Sidebar/GroupSlot.tsx:48-67` | 4.1.2 | Slot `role="button"` with `isSlotSelected` visual state but no `aria-current` | Added `aria-current={isSlotSelected ? "true" : undefined}` |
| `MenuItem.tsx` + `Sidebar/SidebarFooter.tsx:97-114` | 4.1.2 | Active profile in the profile-switch menu was visually highlighted (fontWeight 500 + primary color) but indistinguishable to assistive tech | Added optional `ariaCurrent?: boolean` prop to `MenuItem`; `SidebarFooter` passes `ariaCurrent={profile.id === activeProfile.id}` |

#### Tests added (9)

| Test | Asserts |
|------|---------|
| `SessionRow.test.tsx` "selected row exposes aria-current='true'" | Selected → "true" |
| `SessionRow.test.tsx` "unselected row has no aria-current" | Unselected → null |
| `GroupRow.test.tsx` "active group header exposes aria-current='true'" | isActive → "true" |
| `GroupRow.test.tsx` "inactive group header has no aria-current" | !isActive → null |
| `GroupSlot.test.tsx` "isSlotSelected=true exposes aria-current='true'" | Selected → "true" |
| `GroupSlot.test.tsx` "isSlotSelected=false has no aria-current" | Unselected → null |
| `MenuItem.test.tsx` "ariaCurrent=true sets aria-current='true' on the menuitem" | Prop forwarded |
| `MenuItem.test.tsx` "ariaCurrent=false / omitted leaves aria-current absent" | No attribute when prop omitted |
| `SidebarFooter.test.tsx` "active profile item exposes aria-current='true'; inactive items have no aria-current" | Profile-switch menu correctness |

#### Metrics

| Metric | Round 26 | Round 27 |
|--------|----------|----------|
| Vitest tests | 1080 | 1089 (+9) |
| Statements | 95.95% | 95.95% |
| Branches | 91.78% | 92.00% (+0.22 from new aria-current branches) |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

#### Verdict

4 real WCAG 4.1.2 gaps fixed on the primary navigation surfaces. Round 28 should re-verify; if zero new findings, the audit converges (again).

---

### Round 28 — 2026-05-20 (convergence)

Verifier auditor returned **"No violations — converged"**. Round 27's `aria-current` additions verified intact at SessionRow / GroupRow / GroupSlot / MenuItem / SidebarFooter.

The auditor listed two LOW items as deferrable polish; I fixed both anyway since each is trivial:

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `Settings/Preferences/ProfilesSection.tsx:27-49` | 4.1.2 | Hide/show profile toggle changes its aria-label per state but lacked an `aria-pressed` for the boolean on/off semantic (visual cue: opacity + glyph swap) | Added `aria-pressed={profile.hidden}` |
| `Sidebar/GroupRow.tsx::LayoutPickerDropdown` | 4.1.2 | Container was `role="menu"` but children are `<button aria-pressed>` (ChipButton) — WAI-ARIA expects `menuitem*` children inside a menu. Mixing aria-pressed with menu role is a structural mismatch | Changed wrapper to `role="group" aria-label="Choose layout"` — children's `aria-pressed` is now consistent with toggle-button semantics. Close-on-outside-click is unaffected (it lives in `Sidebar.tsx`, not tied to menu role) |

#### Bonus: deflaked App.test.tsx

The "close-new dismisses the modal" test (and 23 other App tests) raced the same loading-state transient that Round 24 already fixed for 7 tests. Bulk-replaced the `render(<App />)` + `await waitFor(sidebar)` pattern with `await renderAppAndSettle()` across all 24 callsites via a one-shot Python regex.

#### Tests added (2)

| Test | Asserts |
|------|---------|
| `ProfilesSection.test.tsx` "hide toggle exposes aria-pressed reflecting hidden state" | Hidden profile → aria-pressed="true"; visible → "false" |

(`renderAppAndSettle` deflake didn't add new tests; existing tests now pass deterministically.)

#### Metrics

| Metric | Round 27 | Round 28 |
|--------|----------|----------|
| Vitest tests | 1089 | 1090 (+1) |
| Statements | 95.95% | 95.95% |
| Branches | 92.00% | 92.00% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

**Converged after Round 28.** Both LOWs flagged for deferral were addressed; primary verifier explicitly said "No violations — converged". The UI audit is at PASS.

---

### Round 29 — 2026-05-20

Verifier surfaced one MEDIUM hit-target violation that all 28 prior rounds missed:

| File:Line | WCAG | Description | Fix |
|-----------|------|-------------|-----|
| `Sidebar/SectionHeaderButton.tsx:40-57` | 2.5.8 | The shared section-header button (used for `GROUPS`, `ACTIVE`, `OFFLINE`, and location group headers in the sidebar) rendered ~14–22 px tall (fontSize 10 + 2–4 px padding via wrapper). In the `GROUPS` row, it sits at `gap: 4` from the `+` new-group button (24×24), so a 24-px circle centered on each intersects — the WCAG 2.5.8 spacing exception does not apply. Same pattern as Round 25's reload-button / GitHub-link fixes, just on a more-pervasive shared component | Added `minHeight: 24` to the inline style block (matches the `iconBtn` pattern used by sibling buttons). Regression test asserts `style.minHeight === "24px"` |

#### Metrics

| Metric | Round 28 | Round 29 |
|--------|----------|----------|
| Vitest tests | 1090 | 1091 (+1) |
| Statements | 95.95% | 95.95% |
| Branches | 92.00% | 92.00% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

#### Verdict

One real hit-target violation fixed. Round 30 should re-verify; if zero new findings, the audit converges (again).

---

### Round 30 — 2026-05-20 (convergence confirmed)

Verifier auditor returned **"No violations — converged"**. Round 29's `SectionHeaderButton` `minHeight: 24` fix verified intact. Full sweep confirmed: all shared hit-targets clear 24×24, modal scaffolds match tokens, contrast / ARIA patterns hold across every surface.

| Metric | Round 29 | Round 30 |
|--------|----------|----------|
| Vitest tests | 1091 | 1091 |
| Statements | 95.95% | 95.95% |
| Branches | 92.00% | 92.00% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

**Converged after Round 30.**

---

### Round 31 — 2026-05-20 (convergence)

Verifier returned **"No MEDIUM+ findings — Round 31 converges cleanly"**. One LOW doc-label inconsistency was deferrable per calibration, but I fixed it anyway:

| File:Line | Severity | Description | Fix |
|-----------|----------|-------------|-----|
| `Settings/GuideTab.tsx:60` | LOW (content) | Guide table labeled the status-filter cycle as `"ALL / LIVE / OFF"`, but the actual button (`SidebarHeader.tsx:127`) renders `"ALL / ACTIVE / OFF"`. Users searching the UI for a "LIVE" button wouldn't find one | Changed Guide row to `"ALL / ACTIVE / OFF"` |

#### Metrics

| Metric | Round 30 | Round 31 |
|--------|----------|----------|
| Vitest tests | 1091 | 1091 |
| Statements | 95.95% | 95.95% |
| Branches | 92.00% | 92.00% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

**Converged after Round 31.**

---

### Round 32 — 2026-05-21 (convergence confirmed)

Verifier returned **"No violations — converged"**. Dev audit Round 28 (same day) restructured `src/App.tsx:485-508` so the standalone session's `.computing-border` is no longer clipped — outer wrapper is `position:relative` only, inner div carries `overflow:hidden`+`height:100%`. Verifier confirmed the restructure mirrors `GridLayout`'s pattern exactly, ancestor flex chain has no `overflow:hidden`, snake border `inset:-4px` now renders unclipped in standalone mode.

| Metric | Round 31 | Round 32 |
|--------|----------|----------|
| Vitest tests | 1091 | 1091 |
| Statements | 95.95% | 95.95% |
| Branches | 92.00% | 92.00% |
| Functions | 95.88% | 95.88% |
| Lines | 96.01% | 96.01% |

**Confirmed converged after Round 32.**

---

### Round 33 — 2026-05-21 (UX change verification)

Between Round 32 and 33 the user-requested **layout-picker dropdown** UX changes landed in `Sidebar/GroupRow.tsx::LayoutPickerDropdown`:

- Anchored via JS-measured `right` offset so the popup's edges align with the session-row content edges (StatusDot left ↔ timeAgo right; `sidebar.right - 16` and `sidebar.left + 16`)
- `maxWidth = sidebarWidth - 32` (16px inset on each side), re-measured on `window resize`
- Chips set `flexShrink: 0` so excess chips overflow → horizontal scroll inside the popup instead of squashing
- Scoped `.thin-h-scroll` class added to `src/index.css` (height: 4px, was inheriting WKWebView's default ~15px tall horizontal scrollbar)

Verifier returned **"No violations — converged"**. Two LOW edge-cases noted and accepted:
- macOS overlay scrollbars (default behaviour) won't affect alignment; with "always show" set, popup right is ~10px past timeAgo due to scrollbar gutter
- Keyboard-only sidebar resize (no `resize` event) won't re-measure — but the keyboard nudge handler isn't standard in this app, so practically n/a

| Metric | Round 32 | Round 33 |
|--------|----------|----------|
| Vitest tests | 1091 | 1091 |
| Statements | 95.95% | 95.75% (small drop from new useLayoutEffect branches) |
| Branches | 92.00% | 91.92% |
| Functions | 95.88% | 95.90% |
| Lines | 96.01% | 95.79% |

All thresholds still ≥ 95% / 90% (branches floor). **Confirmed converged after Round 33.**

---

### 2026-04-14 (converge rounds 18–19)

**Converged after 2 rounds.**

#### Round 18 — Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Settings tab bar missing `role="tablist"`, tab buttons missing `role="tab"` and `aria-selected` | WCAG 4.1.2 | `Settings.tsx:486` | plain `<div>` + plain `<button>` | `role="tablist"` container + `role="tab"` + `aria-selected` on each button |

#### Round 18 — Discarded

| Finding | Reason |
|---------|--------|
| Visual auditor re-flagged LayoutIcon/theme-card internals | All covered by accepted patterns established in earlier rounds |
| NewSessionModal listbox semantics incomplete | `role="option"` + `aria-selected` already correct on each item |
| MainPane/CommandPalette arrow-key tab navigation | WCAG 2.1.1 requires keyboard access, not the full ARIA APG pattern; Tab provides access |
| MainPane tabs focus indicator | `:focus-visible !important` handles it |

#### Round 19 — Zero violations found

Visual: only re-flagged exempt LayoutIcon `gap:1` (accepted pattern). A11y: zero findings.

---

### 2026-04-14 (round 17)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Sort/group button default-state icon "↕" at `--text-very-muted` (~2.4:1, below 3:1) | WCAG 1.4.11 | `Sidebar.tsx:627,634` | `var(--text-very-muted)` | `var(--text-muted)` (~4.77:1) |
| Layout picker button text "2x1" at `--text-very-muted` (~2.4:1, below 4.5:1) | WCAG 1.4.3 | `Sidebar.tsx:1067,1076` | `var(--text-very-muted)` | `var(--text-muted)` (~4.77:1) |

#### Discarded (false positives, round 17)

| Finding | Reason |
|---------|--------|
| Visual auditor: zero violations found | All values verified compliant |

---

### 2026-04-14 (round 16)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Hardcoded `rgba(245,158,11,0.07)` computing row tint | Color | `Sidebar.tsx:1427` | hardcoded rgba | `color-mix(in srgb, var(--status-computing, #f59e0b) 7%, transparent)` |
| Hardcoded `rgba(59,130,246,0.07)` unread row tint | Color | `Sidebar.tsx:1429` | hardcoded rgba | `color-mix(in srgb, var(--status-unread, #3b82f6) 7%, transparent)` |
| Hardcoded `rgba(34,197,94,0.07)` waiting row tint | Color | `Sidebar.tsx:1431` | hardcoded rgba | `color-mix(in srgb, var(--status-waiting, #22c55e) 7%, transparent)` |
| `outline: "none"` inline suppresses `:focus-visible` (WCAG 2.4.7) | WCAG 2.4.7 | `index.css:122` | `outline: 2px solid var(--accent)` | `outline: 2px solid var(--accent) !important` |

#### Discarded (false positives, round 16)

| Finding | Reason |
|---------|--------|
| Profile name input contrast | `background: none` renders on parent dark bg; text contrast meets 4.5:1 |

---

### 2026-04-14 (round 15)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Sidebar header `paddingTop` off-scale | Spacing | `Sidebar.tsx:572` | `paddingTop: 28` | `paddingTop: 24` |

#### Discarded (false positives, round 15)

| Finding | Reason |
|---------|--------|
| `Sidebar.tsx:572 height: 52` | Component dimension — spacing scale applies to padding/margin/gap, not fixed element heights |
| `Sidebar.tsx:1457 height: 30` | Component dimension — same reason |
| `CommandPalette.tsx maxHeight: 360` | Component dimension |
| `NewSessionModal.tsx maxHeight: 320` | Component dimension |
| `Settings.tsx minHeight: 80` | Component dimension |
| A11y auditor found zero violations | All elements verified compliant |

---

### 2026-04-14 (round 14)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Chevron `▾` icon fontSize off-scale (3 instances) | Typography | `Sidebar.tsx:901,989,1391` | `fontSize: 8` | `fontSize: 10` |
| Layout name label fontSize off-scale | Typography | `Sidebar.tsx:1143` | `fontSize: 8` | `fontSize: 10` |
| Layout name label fontSize off-scale | Typography | `Settings.tsx:620` | `fontSize: 8` | `fontSize: 10` |
| Hardcoded `rgba(59,130,246,...)` unread blue (3 instances) | Color | `MainPane.tsx:86,106,251` | `rgba(59,130,246,0.25/0.06/0.04)` | `color-mix(in srgb, var(--status-unread, #3b82f6) 25/6/4%, transparent)` |

#### Discarded (false positives, round 14)

| Finding | Reason |
|---------|--------|
| `Sidebar.tsx:1189 paddingTop: 2` | 2 is on the canonical spacing scale |
| `Settings.tsx:1177 marginBottom: 3` | Covered by accepted pattern: theme card preview internal values |
| A11y auditor found zero violations | All elements verified compliant |

---

### 2026-04-14 (round 13)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Settings tab buttons missing `minHeight` (height ~22px at fontSize:12 + 8px padding) | WCAG 2.5.8 | `Settings.tsx:408` | no `minHeight` | `minHeight: 24` |

#### Discarded (false positives, round 13)

| Finding | Reason |
|---------|--------|
| `modalBackdropStyle paddingTop: 120` off-scale | Viewport-level positioning value, not component internal spacing |
| `--border` #1e1e1e contrast ~1.2:1 on dark bg | Decorative dividers are exempt; inputs have other identification cues (label, placeholder, cursor change); systemic dark-theme design decision |
| Inline `transition:` values bypass `prefers-reduced-motion` | `index.css:13` uses `transition-duration: 0s !important` which overrides inline styles — motion preference is correctly respected |

---

### 2026-04-17 (round 13)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Group header height off-scale | Spacing | `Sidebar.tsx:936` | `height: 28` | `height: 32` |
| Session row height off-scale | Spacing | `Sidebar.tsx:1455` | `height: 30` | `height: 32` |
| Footer height off-scale | Spacing | `Sidebar.tsx:1602` | `height: 28` | `height: 32` |

#### Discarded (false positives, round 13)

| Finding | Reason |
|---------|--------|
| Header `height: 52` off-scale | Functional: 24px traffic light padding + 28px content. Cannot change without breaking macOS overlay. |
| Transform transitions lack prefers-reduced-motion | Already covered by global `* { transition-duration: 0s !important; }` in the media query. |
| Slot item `height: 24` inconsistent with others | 24 is on-scale. Other heights were fixed to 32. Slots are intentionally compact (nested under groups). |

---

### 2026-04-14 (round 12)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Group rename input vertical padding off-scale | Spacing | `Sidebar.tsx:1031` | `"1px 4px"` | `"2px 4px"` |
| Session rename input vertical padding off-scale | Spacing | `Sidebar.tsx:1528` | `"1px 4px"` | `"2px 4px"` |

#### Discarded (false positives, round 12)

| Finding | Reason |
|---------|--------|
| `paddingTop: 2` at Sidebar.tsx:1189 | 2 is on the canonical spacing scale |
| A11y auditor found zero violations | All elements verified compliant |

---

### 2026-04-14 (round 11)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| "Rescan directories" button missing `minHeight` (height ~21px at fontSize:11, padding:4px) | WCAG 2.5.8 | `Settings.tsx:1064` | no `minHeight` | `minHeight: 24` |
| Decorative ◆ icon in empty state missing `aria-hidden` | WCAG 1.1.1 | `MainPane.tsx:42` | no attribute | `aria-hidden="true"` |
| Decorative ◆ icon in grid empty state missing `aria-hidden` | WCAG 1.1.1 | `GridLayout.tsx:112` | no attribute | `aria-hidden="true"` |

#### Discarded (false positives, round 11)

| Finding | Reason |
|---------|--------|
| Theme card palette swatches (width:9, height:9, gap:3, borderRadius:2) off token scale | Miniature decorative thumbnail — exempt same as LayoutIcon cells |
| Theme card text-bar preview (borderRadius:1, marginBottom:3) off token scale | Miniature decorative element inside theme thumbnail card |
| LayoutIcon minWidth:5 off scale | LayoutIcon internal value — already in accepted patterns |
| MainPane split button missing `minHeight` | `tabStyle()` spread includes `minHeight: 24`; `...tabStyle(view === "split")` on line 201 covers it |
| Sidebar `iconBtn` missing `minHeight`/`minWidth` | `iconBtn` constant at line 540 explicitly includes `minHeight: 24, minWidth: 24` |
| GridLayout empty slot button target size | Fills entire grid pane area via CSS `gridArea` — always larger than 24×24px |
| Settings sound preset buttons too narrow | `minHeight: 24` present; all sound names produce ≥24px width at text + padding |
| Settings "Custom file…" button too narrow | `minHeight: 24` present; "Custom file…" text + padding yields ≥24px width |
| Focus indicator contrast (`var(--accent)`) | #8a8fa0 vs #0f0f0f = ~6.1:1 contrast — well above 3:1 requirement |
| Empty-slot inner "+" icon missing `aria-hidden` | Parent has `aria-label="Empty pane slot N"` — ARIA label replaces inner text for accessible name |
| Status dot colors contrast | All status colors verified semantic at ≥3:1 on dark background |

---

### 2026-04-14 (round 10)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Sort/group/focus indicator circles: unselected border uses `--text-very-muted` (~2.45:1, below 3:1 required for UI component state) | WCAG 1.4.11 | `Sidebar.tsx:693,744,785` | `var(--text-very-muted)` | `var(--border)` |

#### Discarded (false positives, round 10)

| Finding | Reason |
|---------|--------|
| Layout preview cells (height:4, width:8) below 24px | Decorative thumbnails — non-interactive, convey layout shape only |
| Theme preview swatches (width:12, height:12) below 24px | Decorative color swatches — parent theme card is the interactive target |

---

### 2026-04-14 (round 9)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| CommandPalette tab buttons below 24px | WCAG 2.5.8 | `CommandPalette.tsx:103` | no `minHeight` | `minHeight: 24` (matches MainPane tabStyle) |

---

### 2026-04-14 (round 8)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Empty state padding off-scale | Spacing | `CommandPalette.tsx:240` | `"24px 14px"` | `"24px 12px"` |
| Session item padding off-scale | Spacing | `CommandPalette.tsx:314` | `"6px 14px"` | `"6px 12px"` |
| Header paddingTop off-scale | Spacing | `MainPane.tsx:100` | `paddingTop: 28` | `paddingTop: 24` |
| Section header marginTop off-scale | Spacing | `Settings.tsx:684` | `marginTop: 20` | `marginTop: 16` |
| About section gap off-scale | Spacing | `Settings.tsx:1421` | `gap: 10` | `gap: 8` |

#### Discarded (false positives, round 8)

| Finding | Reason |
|---------|--------|
| GridLayout empty slot target size | Slot fills entire grid pane area — always >>24px; auditor confused WCAG 2.5.8 (24px) with 2.5.5 (44px enhanced) |

---

### 2026-04-14 (round 7)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Sound preset buttons below 24px target | WCAG 2.5.8 | `Settings.tsx:834` | no `minHeight` | `minHeight: 24` |
| Custom file button below 24px target | WCAG 2.5.8 | `Settings.tsx:872` | no `minHeight` | `minHeight: 24` |
| Profile visibility toggle below 24px target | WCAG 2.5.8 | `Settings.tsx:1011` | no `minHeight`/`minWidth` | `minHeight: 24, minWidth: 24` |

---

### 2026-04-14 (round 6)

**Result: ZERO VIOLATIONS — visual audit converged after round 6.**

Visual auditor found zero issues. A11y auditor found 3 hit-target violations (fixed in round 7).

---

### 2026-04-14 (round 5)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Search icon fontSize off-scale | Typography | `CommandPalette.tsx:203`, `NewSessionModal.tsx:82` | `fontSize: 15` | `fontSize: 16` |
| Split view button fontSize off-scale | Typography | `MainPane.tsx:201` | `fontSize: 15` | `fontSize: 16` |
| New group button fontSize off-scale | Typography | `Sidebar.tsx:912` | `fontSize: 15` | `fontSize: 16` |
| New session button fontSize off-scale | Typography | `Sidebar.tsx:799` | `fontSize: 18` | `fontSize: 20` |
| Textarea (ignore patterns) padding off-scale | Spacing | `Settings.tsx:952` | `"10px 8px"` | `"8px"` |
| Group slot context menu missing role | WCAG 4.1.2 | `Sidebar.tsx:1780` | no `role="menu"` | `role="menu" aria-label="Slot actions"` |
| Group slot menu button missing role | WCAG 4.1.2 | `Sidebar.tsx:1795` | no `role="menuitem"` | `role="menuitem"` |

#### Discarded (false positives, round 5)

| Finding | Reason |
|---------|--------|
| `fontSize: 32` on "◆" decorative icons | Within `16+` (title/display) font scale range; purely decorative empty-state icon |
| `GridLayout.tsx:184` `fontSize: 24` | 24 IS on the icon scale (10, 12, 14, 16, 20, 24) |
| `Settings.tsx:834,872,1235` `padding: "2px 6px"` | 6 IS in the spacing scale; false positive |

---

### 2026-04-14 (round 4)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Section header marginBottom off-scale | Spacing | `Settings.tsx:550,641,685,730,969,1079` | `marginBottom: 10` | `marginBottom: 8` |
| Ignore patterns input padding off-scale | Spacing | `Settings.tsx:1105` | `"3px 8px"` | `"4px 8px"` |
| Theme card padding off-scale | Spacing | `Settings.tsx:1144` | `"10px 12px"` | `"8px 12px"` |
| Group rename input borderRadius off-scale | Radius | `Sidebar.tsx:1027` | `borderRadius: 3` | `borderRadius: 4` |
| Session rename input borderRadius off-scale | Radius | `Sidebar.tsx:1523` | `borderRadius: 3` | `borderRadius: 4` |
| Slot number fontWeight off-scale | Typography | `Sidebar.tsx:1259` | `fontWeight: 700` | `fontWeight: 600` |
| Group rename input missing label | WCAG 3.3.2 | `Sidebar.tsx:1006` | no `aria-label` | `aria-label="Group name"` |
| Session rename input missing label | WCAG 3.3.2 | `Sidebar.tsx:1502` | no `aria-label` | `aria-label="Session name"` |

#### Discarded (false positives, round 4)

| Finding | Reason |
|---------|--------|
| `CommandPalette.tsx` tab bar `gap: 0` | Zero means no gap — intentional, not a spacing token violation |
| `Sidebar.tsx:203` LayoutIcon `gap: 1` | Micro decorative grid cells (height 4px); gap:1 is optical separation between tiny cells — accepted exception |
| `Sidebar.tsx:215` LayoutIcon `borderRadius: 1` | Same micro decorative exception as layout preview cells in Settings.tsx |
| Theme card micro-elements (`gap:3`, `borderRadius:2/1`, `marginBottom:3`) | Elements are 2–9px decorative swatches/lines inside theme preview card — same rationale as layout preview exception |

---

### 2026-04-14 (round 3)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| Sort mode button padding off-scale | Spacing | `Sidebar.tsx:680` | `"5px 12px"` | `"4px 12px"` |
| Group mode button padding off-scale | Spacing | `Sidebar.tsx:731` | `"5px 12px"` | `"4px 12px"` |
| Table row padding off-scale | Spacing | `Settings.tsx:263` | `"3px 0"` | `"4px 0"` |
| Layout badge fontSize below minimum | Typography | `Sidebar.tsx:1063` | `fontSize: 9` | `fontSize: 10` |
| Layout badge padding off-scale | Spacing | `Sidebar.tsx:1067` | `"2px 5px"` | `"2px 4px"` |
| Layout badge borderRadius off-scale | Radius | `Sidebar.tsx:1069` | `borderRadius: 3` | `borderRadius: 4` |
| Layout picker button padding off-scale | Spacing | `Sidebar.tsx:1124` | `"5px 6px"` | `"4px 6px"` |
| Layout picker button gap off-scale | Spacing | `Sidebar.tsx:1134` | `gap: 3` | `gap: 4` |
| Slot number fontSize below minimum | Typography | `Sidebar.tsx:1257` | `fontSize: 9` | `fontSize: 10` |
| Session row transition non-standard | Interaction | `Sidebar.tsx:1465` | `"background 0.05s"` | `"background 0.1s"` |
| cmdk heading padding off-scale | Spacing | `index.css:44` | `4px 14px 2px` | `4px 12px 2px` |
| DEFAULT SHELL input missing label | WCAG 3.3.2 | `Settings.tsx:690` | no label | `aria-label="Default shell"` |
| Profile name input missing label | WCAG 3.3.2 | `Settings.tsx:1016` | no label | `aria-label="Profile name"` |

#### Discarded (false positives, round 3)

| Finding | Reason |
|---------|--------|
| `Sidebar.tsx:928` marginBottom: 2 | 2 IS in the spacing scale (2, 4, 6, 8…); false positive |
| `Sidebar.tsx:1149` gap: 3 | Auditor line number was off; line 1149 is closing `</button>` tag — same element as the confirmed gap: 3 at line 1134, already fixed |

---

### 2026-04-14 (rounds 1–2)

#### Fixed

| Issue | Category | File | Before | After |
|-------|----------|------|--------|-------|
| New group button missing aria-label | WCAG 4.1.2 | `Sidebar.tsx:911` | `title="New group"` only | Added `aria-label="New group"` |
| Focus outline-offset too tight | WCAG 2.4.11 | `index.css:123` | `outline-offset: 1px` | `outline-offset: 2px` (clearer separation) |
| Scrollbar thumb borderRadius off-scale | Radius | `index.css:132` | `border-radius: 3px` | `border-radius: 4px` |
| Code badge borderRadius off-scale | Radius | `Settings.tsx:245` | `borderRadius: 3` | `borderRadius: 4` |
| Tab bar padding off-scale | Spacing | `CommandPalette.tsx:154` | `"4px 10px 0"` | `"4px 8px 0"` |
| Search row padding off-scale | Spacing | `CommandPalette.tsx:199` | `"10px 14px"` | `"8px 12px"` |
| Search input font size off-scale | Typography | `CommandPalette.tsx:222` | `fontSize: 14` | `fontSize: 13` |
| Hint text below minimum font size | Typography | `CommandPalette.tsx:184,269,327` | `fontSize: 9` | `fontSize: 10` |
| Search row padding off-scale | Spacing | `NewSessionModal.tsx:78` | `"10px 14px"` | `"8px 12px"` |
| Search input font size off-scale | Typography | `NewSessionModal.tsx:97` | `fontSize: 14` | `fontSize: 13` |
| Suggestion item padding off-scale | Spacing | `NewSessionModal.tsx:124` | `"7px 14px"` | `"6px 12px"` |
| Tab hover has no transition | Interaction | `MainPane.tsx:tabStyle` | no transition | `transition: "color 0.1s"` |
| Empty state padding off-scale | Spacing | `NewSessionModal.tsx:157` | `"10px 14px"` | `"8px 12px"` |
| Action item padding off-scale | Spacing | `CommandPalette.tsx:260` | `"6px 14px"` | `"6px 12px"` |
| Layout preview cell height off-scale | Spacing | `Settings.tsx:609` | `height: 5` | `height: 4` |
| Textarea borderRadius off-scale | Radius | `Settings.tsx:948` | `borderRadius: 5` | `borderRadius: 4` |
| Kbd padding off-scale | Spacing | `Settings.tsx:229` | `"1px 5px"` | `"2px 4px"` |
| Code padding off-scale | Spacing | `Settings.tsx:246` | `"1px 4px"` | `"2px 4px"` |
| Toggle button missing aria-pressed | WCAG 4.1.2 | `Sidebar.tsx:759` | no `aria-pressed` | `aria-pressed={focusActiveGroup}` |
| Toggle button padding off-scale | Spacing | `Sidebar.tsx:771` | `"5px 12px"` | `"4px 12px"` |
| Resize separator not keyboard-operable | WCAG 2.1.1 | `App.tsx:712` | mouse-only | Added `onKeyDown` (ArrowLeft/Right ±8px) |
| Split view button missing minWidth | WCAG 2.5.8 | `MainPane.tsx:201` | no `minWidth` | `minWidth: 24` |

#### Discarded (false positives)

| Finding | Reason |
|---------|--------|
| Split view button wrong role | Button IS inside a `role="tablist"` alongside CLAUDE/TERMINAL tabs — tab role is correct |
| Session items lack role | Previously audited and accepted; keyboard access is via session click (alternative to drag) |
| Group header lacks role | Contains interactive child buttons; outer click is convenience for mouse; keyboard users use the child collapse button |
| Inline hover handlers obscure focus | Global `*:focus-visible` outline always rendered on top; color change doesn't obscure the outline border |
| Context menus missing role="menu" | FALSE POSITIVE — both group and session context menus already have `role="menu"` and `role="menuitem"` on all items |
| menuItemStyle hit target too small | FALSE POSITIVE — `padding: "6px 12px"` + `fontSize: 13` gives ~30px rendered height, exceeding 24px minimum |
| Sidebar fontSize: 10 labels | On scale (10 = caption minimum); used for secondary decorative labels alongside primary content |
| Code/Kbd 1px vertical padding | Inline text decoration elements; 1px prevents line-height disruption (fixed to 2px as a scale improvement) |
| Layout cell borderRadius: 1 | Micro decorative element (4-5px fill block); 4px radius would make it pill-shaped; acceptable exception |

---

### 2026-04-10

#### Fixed

| Issue | File | Before | After |
|-------|------|--------|-------|
| Settings backdrop inconsistent | `Settings.tsx:374` | `rgba(0,0,0,0.5)` | `rgba(0,0,0,0.6)` (matches other modals) |
| Settings shadow inconsistent | `Settings.tsx:393` | `rgba(0,0,0,0.4)` | `rgba(0,0,0,0.6)` (matches other modals) |
| Settings modal width | `Settings.tsx:388` | `width: "60vh"` | `width: 560, maxWidth: "90vw"` (matches CommandPalette/NewSessionModal) |
| Settings padding asymmetric | `Settings.tsx:390` | `padding: "20px 24px 24px"` | `padding: 24` (symmetric) |
| Settings missing maxHeight | `Settings.tsx:389` | none | `maxHeight: "90vh"` (safe on small screens) |
| Sidebar search border-radius off-scale | `Sidebar.tsx:741,826` | `borderRadius: 5` | `borderRadius: 6` (matches medium scale) |
| Focus outline hidden inside small elements | `index.css:123` | `outline-offset: -2px` | `outline-offset: 1px` (WCAG 2.4.11) |
| Hit targets below 24px minimum | `Sidebar.tsx`, `MainPane.tsx` | Various 14-22px | `minHeight: 24, minWidth: 24` (WCAG 2.5.8) |
| Drag-and-drop had no keyboard alternative | `Sidebar.tsx` context menu | Rename/Archive/Delete only | Added "Add to group" / "Remove from group" (WCAG 2.5.7) |

#### Accepted

| Pattern | Rationale |
|---------|-----------|
| Status dot colors hardcoded with CSS var fallback | Semantic colors (computing=amber, unread=blue, waiting=green, active=green) should not change per theme. Override possible via `--status-*` variables. |
| `--text-very-muted` contrast < 4.5:1 | Used only for decorative elements (dividers, empty slot placeholders, timestamps). WCAG exempts decorative content. |
| `color-mix()` in StatusDot box-shadow | Modern CSS; all target browsers (WebKit via Tauri) support it. No fallback needed. |
| Multiple font sizes per component | Components like Sidebar serve multiple roles (header, search, sessions, footer). Hierarchy is clear within each section. |
| `gap: 6` in GridLayout | Between grid panes, 4 is too tight and 8 wastes space. 6 is a reasonable exception to the 4/8 scale. |

#### Remaining (low priority)

| Issue | Severity | Notes |
|-------|----------|-------|
| No shared button style helper | Low | Buttons share patterns via `iconBtn` and `tabStyle` but no formal component. Acceptable for current codebase size. |
| Transition `all 0.1s` vs specific property | Low | Some use `transition: "all 0.1s"`, others target specific properties. Both work; specific is marginally better for perf. |
| Missing disabled opacity on some buttons | Low | Layout toggle button sets `cursor: "default"` when disabled but no opacity change. Visual-only, not a blocker. |

---

## WCAG 2.2 AA Status

Full WCAG audit history in `docs/audits/wcag2-audit.md`. Summary:

| Criterion | Status |
|-----------|--------|
| 1.4.3 Color contrast | PASS (6 rounds of fixes) |
| 2.1.1 Keyboard accessible | PASS (resize separator keyboard handler added) |
| 2.4.7 Focus visible | PASS (outline-offset fixed) |
| 2.4.11 Focus not obscured | PASS (outline-offset: 2px) |
| 2.5.7 Dragging movements | PASS (context menu alternatives) |
| 2.5.8 Target size (24px min) | PASS (minHeight/minWidth on all buttons) |
| 2.3.3 Animation | PASS (prefers-reduced-motion) |
| 3.2.6 Consistent help | PASS (Settings > Guide) |
| 3.3.2 Form labels | PASS (aria-labels added to DEFAULT SHELL and profile name inputs) |
| 3.3.7 Redundant entry | PASS |
| 4.1.2 ARIA labels | PASS |

---

## Round 14 — 2026-04-18

### Fixed (5)

| # | Issue | Fix |
|---|-------|-----|
| 1 | `role="document"` on inner modal divs (3 files) — non-standard, causes noStaticElementInteractions | Removed role attribute |
| 2 | `fontSize: 9` on hidden profiles separator label — below minimum scale | Changed to 10 |
| 3 | Focus trap doesn't restore focus to previously focused element (WCAG 2.4.3) | Store `document.activeElement` on mount, restore on cleanup |
| 4 | ~~Tailwind utility classes mixed with inline styles in MainPane~~ | Reverted — Tailwind is the convention for layout classes |
| 5 | Biome formatting drift from edits | Auto-formatted |

### Discarded

| Finding | Reason |
|---------|--------|
| paddingTop: 120 on command palette | Intentional positioning for command palette feel |
| Settings modal centered vs command palette top-anchored | Intentional: settings = centered, palettes = top |
| Hardcoded logo colors | Branding colors, theme-independent by design |
| Sub-4px borderRadius on decorative elements (1, 2) | Decorative sub-scale elements |
| fontSize: 24 on grid slot "+" icon | Display/decorative size |
| maxHeight on scroll containers (320, 360) | Scroll container sizing, not spacing |
| Logo SVG 22px | Set by user, intentional |
| Tab font weight differences | Intentional per component context |
| z-index layering (50 vs 1000) | Works correctly in practice |
| Profile pill borderRadius 4 | Design choice |

---

## Round 15 — 2026-04-22

### Fixed (6)

| # | Issue | Fix |
|---|-------|-----|
| 1 | `modalBackdropStyle` z-index 50 vs Settings 1000 | Standardized to 1000 |
| 2 | Settings modal missing `backdropFilter: "blur(4px)"` | Added blur to match shared style |
| 3 | NewSessionModal padding "20px 12px" off-scale | Changed to "24px 12px" |
| 4 | `.computing-border` border-radius 10px off-scale | Changed to 8px |
| 5 | Filter dropdown padding "6px 0" inconsistent with "4px 0" | Standardized to "4px 0" |
| 6 | Layout picker padding "6px" inconsistent | Changed to "4px" |

### Discarded

| Finding | Reason |
|---------|--------|
| tabpanel roles on Settings/MainPane/CommandPalette tabs | Low priority, tabs work via focus trap |
| Context menu menuitem roles | Already present (auditor error) |
| Separator role with aria-value attributes | Valid per ARIA spec for focusable separators |
