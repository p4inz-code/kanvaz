# Screen audit and fix plan

*2026-12-05. Written for Kanvaz 9.9.0 (published) and the 9.9.1 plan. Audit only: nothing here is built.
Screens checked in the real app on a scratch profile: Home, Board with the island, Settings panel,
Properties, Layers, Tasks, Map, About, Shortcuts, Doctor, island editor, update card, light theme, and the
setup window (`setup/ui`). Screenshots are in the session scratchpad, not in the repo.*

## Skills used, in order

better-accessibility, better-typography, better-layout, better-colors, better-writing, better-ui.
Ran as checks by hand against the live app: break-ui (long names, narrow window).
Not run: impeccable and design-system (flagged by the install scanner), web-design-guidelines (it fetches
its rules from the web), emil-design-eng, unslop-ui, interface-review (their ground is covered by the six above;
run them on the 9.9.1 beta).

## What is good already

Contrast tokens pass AA in both themes (`test/contrast-test.js`). Long card names truncate with an ellipsis
and Layers rows do not overflow. The island fits at 900 px wide. State words (OK, Skipped) are written, not
colour only. The update card is a real progress bar with a name and a value. The setup window is clear,
honest about the unknown publisher warning, and shows no fake numbers in its form.

## Findings

Severity: High breaks a task or a rule, Medium is a real gap, Low is polish. Size: S under an hour, M a few
hours, L a day or more.

### Accessibility (better-accessibility)

| # | Sev | Where | Evidence | Fix | Size |
|---|---|---|---|---|---|
| A1 | High | Title bar, island | 13 of 51 interactive controls have no accessible name: undo, redo, new, open, import, save, MoodLock, minimise, maximise, close, two note text areas and one input. Hints exist as `data-tooltip` only. | One shim copies each hint into `aria-label` on load and when buttons are added. Add names to the note text areas. | S |
| A2 | Medium | All screens | 8 `outline: none` rules and 2 `:focus-visible` rules in `main.css`. | One focus ring token and a `:focus-visible` rule for buttons, links, inputs and cards. Check each of the 8 has a replacement. | M |
| A3 | Medium | Island editor, About, Shortcuts, Doctor | Overlays are plain `div`s: no `role="dialog"`, no `aria-modal`, no focus trap, no focus return. | One dialog helper: role, label, trap, Escape, restore focus. Use it everywhere. | M |
| A4 | Medium | Board | Targets under 24 px: note preview toggle 22 by 18, Board and Map tabs 66 by 20. | Raise to 24 minimum, 32 where it fits. | S |
| A5 | Medium | Custom drop-down | List items are buttons with no `option` role, so the list is not announced as a list. | `role="option"` and `aria-selected`, `aria-activedescendant` on the button. | S |
| A6 | Medium | Update card, About | Progress has no accessible name and ready and error states are not announced. | `aria-label="Update download"`, a polite live region for ready and error. | S |
| A7 | Low | Cards, status bar | 11 text nodes under 11 px. | Raise to 11 or 12 px. | S |
| A8 | Low | Drag-only paths | Crop handles have no size boxes, card rotation will need an angle box. | Width and height boxes in the crop dialog, angle box with rotation. | M |

### Type and wording (better-typography, better-writing)

| # | Sev | Where | Evidence | Fix | Size |
|---|---|---|---|---|---|
| T1 | High | Home, Properties, Settings, Shortcuts | Uppercase tracked section labels (QUICK START, TRANSFORM, APPEARANCE, CANVAS). `DESIGN_RULES.md` bans them. | Sentence case, no tracking. | S |
| T2 | High | Home | "Good evening, MYSTERIOUSPUNK": a generic greeting and the Windows user name in capitals at 45 px. | Drop the greeting. Title the page "Boards" or show the last board first. | S |
| T3 | Medium | Settings | Labels wrap to three lines, and drop-downs cut text ("Hairline (def...", "Low (de..."). | Short label plus one helper line, control wide enough for its longest value. Covered by the Settings redesign. | M |
| T4 | Medium | Shortcuts | A narrow description column wraps to five lines ("Zoom with no scroll wheel (drawing tablet)"). | Two columns, key then action, short actions, one list that scrolls. | M |
| T5 | Medium | Home, Tasks, Settings | Em dashes in visible text: What's new rows ("2026-12-05 — ..."), "No tasks yet — add one above...", "3D — origin axes", "Game Dev — tile grid". | Replace with colon or comma. Show the changelog date and title without the dash. | S |
| T6 | Medium | Boot error toast | Shows "Boot error:" plus a raw message. | Plain sentence and a Doctor link. | S |
| T7 | Low | App | About a dozen font sizes (11 to 45). | Use the design scale (12, 13, 15, 20, 28). | M |
| T8 | Low | Shortcuts, Settings | Long parentheticals in descriptions. | One short sentence per row. | S |

### Layout (better-layout)

| # | Sev | Where | Evidence | Fix | Size |
|---|---|---|---|---|---|
| L1 | High | Home | Three equal Quick Start cards and four equal template cards, which `DESIGN_RULES.md` bans, plus a "New here?" strip that stays after the first run. | Build the approved Home v3 from the real board list. Hide the strip after first run. | L |
| L2 | High | Settings | About 40 flat rows in a 300 px strip. | Full Settings window as approved (rail, summary, folding groups, search, live preview). | L |
| L3 | Medium | Island | With the tray open it is one strip of 20 controls plus a colour square, a bin and the dots. At narrow widths it will crowd. | Group with spacing, keep the bin apart from the tools, move the rarest tools behind the dots at under 1000 px. | M |
| L4 | Medium | Doctor over About over the update card | Overlays stack: Doctor opened on top of About and the update card. | Close the others before opening a dialog. | S |
| L5 | Low | Update card | Sits on top of the minimap. | Stack the card above the minimap. | S |
| L6 | Low | Properties | No angle or rotation fields. | Part of the rotation work. | M |

### Colour (better-colors)

| # | Sev | Where | Evidence | Fix | Size |
|---|---|---|---|---|---|
| C1 | Medium | Settings | Grid and background colour rows show a grey swatch while the value is Auto, which reads as a set colour. | Show "Auto" until a colour is set. In the redesign. | S |
| C2 | Medium | Cards | Small grey text on card bars ("0 chars", 11 px) is measured only through tokens. | Measure rendered pairs in both themes and raise any under 4.5 to 1. Not verified yet. | S |
| C3 | Low | Island | The stroke colour square uses the same purple as the active state, so it can look "on". | Frame it in a neutral border and label it. | S |
| C4 | Low | Light theme | The accent turns blue in light. This is deliberate, but the lock board and docs show purple only. | Note it in the guide, or keep the purple. Owner's call. | S |

### Surfaces and icons (better-ui)

| # | Sev | Where | Evidence | Fix | Size |
|---|---|---|---|---|---|
| U1 | High | Cards, badges | Evenly rounded cards and pill badges (NOTE, FILE). 19 `border-radius: 999px` or `50%` rules. `DESIGN_RULES.md` says one sharp corner, no pills. | Square-cut chips, one sharp corner on cards through the Corner shape setting default. | M |
| U2 | Medium | Menus, dialogs, About | Single-layer shadows. The approved lock board uses a three-layer shadow. | One shadow token set, used everywhere. | S |
| U3 | Medium | Island, Home, title bar | Hand-drawn SVGs at 2 px stroke beside Lucide at 1.75 px in the new parts. | Move every icon to Lucide at 1.75 and credit it in `THIRD_PARTY_NOTICES.md`. | M |
| U4 | Low | Side panels, dialogs | `overscroll-behavior: contain` not confirmed. | Add to panels and dialogs. Not verified. | S |

### Setup window (all skills)

| # | Sev | Evidence | Fix | Size |
|---|---|---|---|---|
| I1 | High | The left picture shows a mock board with a status line ("Cards 5, Zoom 100%, Pos 0, 0") and "5 cards selected". They are sample values in a shipped window, which `P4INZ_RULES.md` rule 5 forbids. | Draw the picture without readouts, or say it is an illustration. | S |
| I2 | Medium | "Infinite canvas. Endless ideas." is a stock line. | Say what Kanvaz is: "A reference board for creative artists." | S |
| I3 | Medium | The folder shows a cut-off path and the real window has no size or free-space line, only the preview has. | Show the real size and free space from the installer. | M |
| I4 | Low | Rounded buttons and pill switches, light only. | Match the one sharp corner rule. Dark theme is optional. | M |

## Fix plan, in order

1. **Before the 9.9.1 beta (small, safe):** A1, A4, A5, A6, A7, T1, T2, T5, T6, T8, L4, L5, C1, U2, I1, I2. About a day.
2. **With the Settings window:** L2, T3, C1, A2, A3, then T4 (Shortcuts uses the same parts).
3. **With Home v3:** L1, T2, T5, U1 for Home chips.
4. **Visual pass:** U1 cards and badges, U3 icons, T7 type scale, L3 island grouping.
5. **Installer:** I3, I4 after the 9.9.1 beta, because it touches the build.
6. **Measure and re-run:** C2, U4, and the six skills again on the 9.9.1 beta. Then the clean install test.

## Owner's answers (2026-12-05)

1. Light theme accent: blue stays in light theme (C4 closed, mention it in the guide).
2. Home: show the last board, and show a greeting only on the first visit (T2).
3. Installer: keep both, a light and a dark version (I4 becomes a real task).
