# Audit before the 9.9.0 final beta

*2026-12-05. Written for 9.9.0. The order is: this audit, then the final beta, then the owner's clean
install test, then fixes, then the owner says "official".*

## Part 1: what the audit checks (done by Claude, in this order)

Every row ends with a result written into this file, with the real output, before the final beta goes up.

| # | Check | How | Pass means |
|---|---|---|---|
| 1 | Lint and validate | `npm run lint`, `npm run validate` | 0 errors, only the 3 known theme-creator warnings |
| 2 | Every change in the changelog is real | read each 9.9.0 line, open the feature in the real app on a scratch profile | each line was seen working, not only read in code |
| 3 | Our own parts only | validate section 5n7, plus open Settings, Properties, Island editor, Doctor, Home and check no system drop-down, colour window, hint or box shows | none shows |
| 4 | Live properties | change X, Y, W, H, opacity, adjustments, custom values and settings numbers by typing, scrubbing the label and scrubbing the box | the card or setting follows every step, one undo step at the end |
| 5 | Strokes | draw each shape, select, move, resize, rotate, change fill and thickness, erase, delete, undo and redo, save and reopen, export PNG | every step survives save and reopen, export is not clipped |
| 6 | Island | hide a default tool, add four commands, reset, restart | the choice survives a restart, plugin commands come back |
| 7 | Keys | backtick hides the panel, rebind it in Settings, rebind to a clash and swap, reset | no hardcoded key (test in validate), every key rebindable |
| 8 | Home Screen | turn "Show Home Screen on startup" off, restart three times, also launch by double-clicking a .kanvaz file | no Home Screen and no notice unless it is about an update |
| 9 | Update flow on a beta pair | install a lower beta, publish a higher one, download with the one-line bar and MB/s, cancel, resume, restart | silent restart, boards intact |
| 10 | Installer audit | CI `wrap-setup.ps1` 25 checks on the final beta build | all 25 pass |
| 11 | Message boxes | `tools/test-kzbox.js` in real Electron | 3 of 3 pass (done, 2026-12-05) |
| 12 | Doctor | run on a scratch profile, repair a damaged settings file | repair works, a copy is kept |
| 13 | Speed baseline | open a 200 card board, pan and zoom, note the frame time | recorded, no tuning in 9.9.0 |
| 14 | Every visible word | read each new string in the real window | no placeholder, no demo value, humanizer rules |
| 15 | Issues | each open issue has a reply that says what 9.9.0 does about it | none unanswered |

## Part 2: the owner's clean install test (after the final beta)

On a PC that has never had Kanvaz, or after uninstalling it and deleting its data folder:

1. Install the final beta from the beta lab. The installer window shows the real version and size.
2. First launch: pick the shortcut choices, see the Home Screen once, turn it off, restart.
3. New board, drop pictures, a GIF, a 3D model, a note, a frame.
4. Draw a rectangle, triangle, diamond, star. Select, move, resize, rotate, fill, erase.
5. Edit X, Y, W, H by typing and by dragging the name. Watch the card follow.
6. Crop a picture, both crop modes in Settings.
7. Island: three dots, hide a tool, add your own, restart.
8. Backtick, then rebind it.
9. Settings: grid colour, background colour, ruled lines, zoom sliders, every drop-down.
10. Save, close, reopen. Autosave recovery after killing the app.
11. Doctor, update card (use a lower beta first), uninstall.

Write what you see in the beta lab issue. Anything that looks wrong is fixed before the next beta.

## Part 3: after the owner's test

Fixes, then the changed items are re-run through Part 1, then one more beta if anything changed. When
the owner says "official": merge `beta/9.9.0` to `main`, tag `v9.9.0`, wait for CI, check the assets, and
publish by hand. Nothing in this page publishes anything.

## Moved out of 9.9.0 to keep it testable

Rich text, rotating picture cards, the Doctor redesign, Home built from the real board list, per-card
title overrides, adjust picture, the file window and the Settings redesign go to 9.9.1.
