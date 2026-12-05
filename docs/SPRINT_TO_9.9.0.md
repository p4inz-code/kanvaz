# One sprint to 9.9.0 official

*2026-12-05. Plan only. Nothing here is built until the owner says "go". Version this page was written
for: 9.9.0. It replaces the older 9.9.0 plans for the order of work and keeps their detail pages.*

## How it runs

The owner says "go". The work runs in the order below without stopping to ask, except where a step
says "owner gate". Every step ends with lint, validate, a live test in the real app on a scratch
profile, a guide and changelog line, and a beta in the beta lab. The owner tests the last beta and
says "official". Only then does the version tag and the merge to `main` happen.

Designs are locked first on the lock board (`demo/lock-board/index.html`, version 2). A step whose
design is not locked waits for the lock.

## New in this version of the plan

- The crop tool has its own handles: eight, on the picture, with a rule-of-thirds guide, Shift for a
  fixed shape, aspect choices, and width and height as drag-label boxes.
- The island can be changed. A person removes default tools and adds up to four of their own from a
  list. The choice is saved with the profile. Reset brings the defaults back.
- The backtick key hides and shows the settings panel. Every key in Kanvaz can be rebound, with a
  clash warning and a swap. A test proves no key is hardcoded outside the key table.
- Every number in Kanvaz can be dragged by its name and by its box.
- Real Lucide icons everywhere.

## Steps

| # | Work | Gate | Size |
|---|---|---|---|
| 1 | Push `beta/9.9.0`, merge `main` into it, commit the design board and icons | none | S |
| 2 | The native-element check in `npm run validate` (select, colour input, range, checkbox, `title`, alert, confirm, prompt), with a shrinking allowed list | none | S |
| 3 | Real update test on a beta pair (lower and higher version): download, cancel, resume, restart, silent install | none | S |
| 4 | Shared custom parts, once: hover hint shim (107 titles), drop-down, switch, check box, number box with drag label, tick slider, message box, menu with layered shadow, button shine | design 2 | L |
| 5 | Replace the 15 selects and the native boxes with the shared parts | design 2 | M |
| 6 | Colour picker (square, hue, opacity, hex, RGB, HSL, swatches, contrast line, eyedropper), replace the 8 colour inputs | design 3 | M |
| 7 | Our own message and error boxes in the main process path, replace the 3 | design 2 | S |
| 8 | Drag-label on every numeric property in Kanvaz (Properties, Settings, style bar, Theme Creator, Map View) | design 2 | M |
| 9 | Lucide icons replace the current glyphs, notice file updated | design 2 | M |
| 10 | Update card and Updating screen as the tile board | design 4 | S |
| 11 | Select and move strokes | design 5 | M |
| 12 | More shapes, fill, thickness, angle, and the style bar | design 5 | S |
| 13 | Rotate cards and strokes | design 5 | M |
| 14 | Crop tool with eight handles, aspect list, drag-label size, apply and cancel, undo | design 5 | M |
| 15 | Island you can change: remove defaults, add up to four, save per profile, reset | design 6 | M |
| 16 | Key table: backtick hides the settings panel, default keys, classic preset, first-run switch, clash swap, hardcoded-key test | design 6 | M |
| 17 | Rich text in four steps: styled runs and saving, the floating bar, lists and checklist, paste and old versions | design 7 | L |
| 18 | Doctor redesign: score, parts map, stored-data bar, history, repairs on the rows | design 8 | M |
| 19 | Home Screen from the real board list | design Home | M |
| 20 | Per-card title bar and corner overrides, adjust picture | owner's marks | M |
| 21 | Soak and speed baseline (measure before any tuning), bug sweep on the beta, guide pages for every changed screen, changelog, README, version | none | M |
| 22 | Beta pair to testers, collect replies, fix, final beta | owner gate | S |
| 23 | Owner says "official": merge, tag `v9.9.0`, wait for CI, check the assets, publish by hand | owner gate | S |

## After 9.9.0 official (9.9.1)

Our own file window (design 1, with the keyboard and mouse behaviour shown on the board), scroll
bars, floating panel layout, simplified Settings, type pair, performance work, stronger network
helper, bug hunt page, plugin API upgrade.

## Status of the two research items

The skills document (`docs/SKILLS_TOP5.md`) is done and sits in 40 repos. The references document
(`docs/REFERENCES_BOARDS_AND_CANVAS_APPS.md`) is done, but Gabriel's own references from Discord are
not in it yet. The owner pastes them and they are added.

## Open questions

1. How many tools may the island hold in total? Suggested: no cap on defaults, four of the person's own.
2. Should the backtick key also hide the left tool tray, or only the settings panel? Suggested: only the panel, and Shift+backtick for everything.
3. Does the classic key preset keep the old Tab behaviour? Suggested: yes.
