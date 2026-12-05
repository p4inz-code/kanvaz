# One sprint to 9.9.1 official

*2026-12-05. Plan only. Nothing here is built until the owner says "go". Written for 9.9.1. It replaces the
order of work in `RELEASE_9.9.1_PLAN.md` and pulls in `AUDIT_SCREENS_2026-12-05.md`. All designs on the lock
board, the Settings window, Home v3 and the rich text bar are approved.*

## How the day runs

The owner says "go". The work runs in the blocks below without stopping to ask. Each block ends with lint,
validate, a live test in the real app on a scratch profile, a changelog line and a push. A beta goes to the
beta lab at the end of blocks 3, 6 and 8, so Gabriel and Rad can try it early. The owner tests the last beta
and says "official". Only then: merge to `main`, tag `v9.9.1`, wait for CI, check the assets, publish by hand.

Release notes stay short: one line per item, thanks to Rad and Gabriel, 9.9.1 line, contact line with no
phone or WhatsApp.

## Blocks

| # | Block | What is built | Source | Size |
|---|---|---|---|---|
| 1 | Small safe fixes | Accessible names on every control (A1), 24 px minimum targets (A4), drop-down option roles (A5), progress name and live status (A6), text under 11 px (A7), sentence-case labels, no tracked caps (T1), em dashes out of visible text (T5), plain boot error (T6), one dialog at a time (L4), update card above the minimap (L5), one shadow token set (U2), setup window picture without fake readouts and a real tagline (I1, I2) | audit | M |
| 2 | Dialog and focus parts | One dialog helper with role, label, focus trap, Escape and focus return, used by the island editor, About, Shortcuts, Doctor and the message boxes. One `:focus-visible` ring for everything (A2, A3) | audit | M |
| 3 | Shapes and arrows | Resize after rotate (counter-rotated handles), separate fill colour, fill opacity (beta issue 4), arrow head size and thickness, head shapes (open, sharp filled triangle, dot, none), then curved arrows with a bend handle (issue 45). **Beta 1.** | issues | L |
| 4 | Settings window | The approved full window: rail, summary, foldable groups, search with highlight, live preview, Reset all, "changed" tags, Auto shown for grid and background colour (C1), title bar option Show, Auto-hide, Remove with its buttons moved to the side panel (issue 44), Shortcuts rewritten as one clear list (T4, T8) | design 9 | L |
| 5 | Rotation | Rotate picture and file cards with a handle and an angle box in Properties, Shift snaps to 15 degrees, saved in the board, old Kanvaz reads the card unrotated (issue 38) | issue | M |
| 6 | Keys | The industry default key set plus the "Kanvaz classic" preset and the first-run switch. Every key stays rebindable. **Beta 2.** | plan | M |
| 7 | Rich text | Four steps, each tested alone: styled runs and saving, the floating bar exactly as designed (style list, font list, size box with a draggable name, B I U S, colour, highlight, align, bullets, numbers, checklist, link, clear), lists and checklist, paste and old versions (issue 41) | design 7 | L |
| 8 | Home v3 | Built from the real board list, last board first, a greeting only on the first visit, no equal-card rows, the "New here" strip only before the first board (L1, T2) **Beta 3.** | design Home | L |
| 9 | Look pass | Cards and badges to the one sharp corner and square chips (U1), all icons to Lucide at 1.75 with the notice file updated (U3), type scale 12, 13, 15, 20, 28 (T7), island grouping and overflow behind the dots (L3), `overscroll-behavior` on panels (U4), light-theme accent stays blue and is written in the guide | audit | L |
| 10 | Installer | Dark and light setup window, real size and free space on the form (I3), real tagline, rebuilt through `wrap-setup.ps1` and its 25-check audit | audit | M |
| 11 | Guide, README, screenshots | Every changed screen documented, new screenshots taken from the real app (no video, that comes later), README feature list and build commands, changelog, version bump in `package.json`, lock file and `boards.js` | owner | M |
| 12 | Audit and measure | Rerun the six skills on the real app plus interface-review, emil-design-eng and unslop-ui. Measure real contrast pairs in both themes (C2). Speed baseline on a 200 card board. Every visible word read. Update test beta pair. Results written into `AUDIT_SCREENS_2026-12-05.md` | audit | M |
| 13 | Owner test | The owner's clean install test, fixes, one more beta if anything changed | owner | gate |
| 14 | Official | Merge `beta/9.9.1` to `main`, tag, CI, check assets and the installer audit, publish, reply on every closed issue, short release notes | owner | gate |

## Cut line, if the day runs short

Nothing is dropped silently. The first things to move to 9.9.2 would be, in this order: curved arrows, the dark
installer, the icon swap to Lucide. Everything else is the 9.9.1 promise. If a block fails its live test it is
fixed or held back from the beta, not shipped half done.

## Issues this sprint closes

kanvaz 38 (rotation), 41 (rich text), 44 (title bar), 45 (arrows), beta lab 4 (shape fixes). Each gets a reply
with the automated-reply line and is closed only after Gabriel or the owner has seen the fix.

## Tests added or kept

Native-parts check, layering and PDF checks, contrast test over both themes, the kz-box test in real Electron, a
new check that every control has an accessible name, a rotate-then-resize live test, a save and reopen test for
rich text and rotation, and the installer's 25 checks.

## Risks to know

1. Rich text and Home v3 are the biggest pieces. They are built last in the day so a problem there cannot
   block the smaller fixes.
2. The first 9.9.0 PDF bug showed that a check can pass while a feature is dead. Every block is tested by
   using the feature in the real app, not by the test suite alone.
3. Installer changes rebuild the stub. They run only after the app is stable.
