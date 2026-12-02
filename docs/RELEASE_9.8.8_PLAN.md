# Release 9.8.8: the grid state patch

*Status: implemented on `main`, release 9.8.8 prepared 2026-12-02. The code,
regression check, version bump and changelog are done. The public push, tag and
publish are waiting for the owner's confirmation.*

## What this release fixes

Issue #32, reported on Kubuntu 26.10 against 9.8.7:

> Grid lines return after switching to scratch board even with the setting set
> to off. Set Grid lines to off, switch to Scratch Board, switch back, and the
> board grid is back.

This is a real state bug, not a rendering quirk.

## Cause

Two separate paths ignore `dotGridVisible`:

1. `src/scratch-board.js` `setActive(false)` hides Scratch and sets
   `canvas-grid.style.display = ''`. That removes the inline `none` written
   when Scratch opened, so the board grid comes back even when the setting is
   off. The setting is still `false` in `settings.json`; only the DOM was
   overwritten.
2. `src/scratch-board.js` `drawBackground()` draws Scratch's own ruled lines or
   grid without checking `dotGridVisible`. So the same setting can be off while
   Scratch still shows lines.

`src/ui.js` `applySettings()` already hides `canvas-grid` correctly, and
`drawGrid()` respects the setting for the board. The bug is the Scratch
transition and Scratch's own background.

## Fix

All in `src/scratch-board.js`, plus one line in `src/ui.js`.

- Add a small `gridLinesEnabled()` helper that reads
  `KanvazUI_Extended.getSettings().dotGridVisible`, defaulting to on when
  settings are not available yet.
- In `setActive(false)`, restore `canvas-grid` with
  `display = gridLinesEnabled() ? '' : 'none'` instead of always `''`.
- In `drawBackground()`, fill the Scratch background, then return early when
  `gridLinesEnabled()` is false. The background colour still applies; only the
  lines and grid stop.
- In `applySettings()`, after `drawGrid()`, call `KanvazScratchBoard.redraw()`
  when it exists, so flipping Grid lines while Scratch is open takes effect
  immediately instead of on the next pan.

No new setting, no migration, no file format change.

## Acceptance

- Grid lines off, open Scratch, return to the board: grid stays off.
- Grid lines off, Scratch open: no ruled lines or grid on the Scratch canvas.
- Grid lines on, open Scratch, return: grid is visible again.
- Flip Grid lines while Scratch is open: both surfaces update immediately.
- Scratch background style still cycles between lines, grid and plain colour
  while Grid lines is on.
- Annotations, pan, zoom, Scratch tool shortcuts and theme switching are
  unchanged.
- `npm run lint` and `npm run validate` pass. No new dependency.

## Release steps

1. Implement the four changes above.
2. Add a regression check to `test/validate.js` if it can be done without a
   browser. A static check is honest here: it can confirm `setActive(false)`
   reads `dotGridVisible`, not that the pixels changed. The visual check is
   still manual.
3. Bump the version to 9.8.8 in `package.json`, `package-lock.json`,
   `KanvazBoards.VERSION` and the README build paths.
4. Add the CHANGELOG section with the exact heading shape CI expects.
5. Run `npm run lint`, `npm run validate` and `npm audit --audit-level=high`.
6. Push `main`, tag `v9.8.8`, wait for every job, read the draft, then publish.

## Changelog draft

```markdown
## [9.8.8] — 2026-12-XX — Grid lines stay off when you leave Scratch Board

### Fixed
- **Grid lines no longer come back after Scratch Board.** With Settings →
  Appearance → Grid lines off, opening Scratch Board and returning to the
  board left the grid visible again. Scratch's own ruled lines and grid also
  ignored the setting. Both surfaces now read the same value, and changing it
  while Scratch is open updates immediately. Issue 32.
```

## Issue reply draft

```markdown
Thanks for the clear reproduction, and for naming the exact version and OS.

Confirmed. This is a real state bug. Scratch Board hides the board grid when it
opens, but the code that leaves Scratch sets the grid back to visible without
checking the Grid lines setting. Scratch's own background also draws its grid
independently, so the same setting was being ignored in two places.

The fix is small: both paths will read `dotGridVisible`, and changing the
setting while Scratch is open will redraw it immediately. It is going into the
next patch. I cannot give a fixed date, but the work is under way and the patch
may land in a few days.

Regards,
Atharva Patil
P4inz Interactive Labs
```
