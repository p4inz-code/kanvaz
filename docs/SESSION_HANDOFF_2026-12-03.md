# Session handoff, 2026-12-03

*Written by the Codebuff agent (Buffy) at the end of the 9.9.0 local pass. Read
this after `docs/AGENT_GUIDE.md` and before touching the 9.9.0 work. Everything
here is uncommitted and unpushed on purpose: the owner tests first.*

## What the owner asked for

Try the macOS build immediately, leave it if it cannot run here, then build what
remains of 9.9.0, run lint, validate, a code review and a security review, draft
everything, and do not push. The owner is switching back to a different agent
(Claude) and wants that agent to read every planned item and its status, then
report before changing anything.

## What was done

### macOS build: not possible on this machine

`npx electron-builder --mac --publish never` refuses with

```
• Build for macOS is supported only on macOS, please see https://electron.build/multi-platform-build
```

This is an electron-builder platform restriction, not a Kanvaz bug. No retry was
attempted, and none should be. The 9.8.8 dmg is still missing and the release
body still says so. To build it: use a real Mac, `npm ci`, then
`npx electron-builder --mac --publish never`, then upload the dmg,
`latest-mac.yml` and the macOS checksum by hand and remove the note.

### Shipped changes, unreleased

1. **Resize handles** (`src/main.css`, `src/cards.js`). Corner handles are 14 to
   22 px rounded squares with a 2 px radius. Edge handles are bars, 4 px thick by
   16 to 26 px long, instead of single dots. There is a `::before` inset of -6 px
   for the grab area, `--handle-scale` drives hover 1.25 and drag 1.4, and each
   handle keeps its own centering transform.
   `buildResizeHandles()` now uses `HANDLE_SIZE`, `EDGE_LENGTH`, `HALF_OFFSET`,
   `EDGE_OFFSET` and `BAR_OFFSET`, and no longer writes an inline `transform`,
   because that would override the CSS hover growth.
   Deviation from the plan: the corners are not rotated 22.5 degrees. A slightly
   tilted square reads as a rendering glitch at small sizes, and that is recorded
   in `docs/RELEASE_9.9.0_PLAN.md`.
2. **Corner shape and image border settings** (`src/ui.js`). `SETTINGS_VERSION`
   went 4 to 5. New defaults are `cardCorners: 'soft'` and
   `imageBorder: 'hairline'`. The new `{from: 4, to: 5}` migration pins an
   existing `settings.json` to `cardCorners = 'round'`, so no current user's board
   changes shape. `applySettings()` sets `--radius-card` on
   `document.documentElement` (0 px, 6 px, 14 px) and paints the
   `.card-image` / `.card-gif` border for None, Hairline and Accent. The
   `hideImageChrome` style block is still appended after it, so that setting keeps
   winning. Two rows were added to the Appearance list and two entries to
   `SETTINGS_SEARCH_INDEX`.

### Docs updated in the same pass

- `CHANGELOG.md` gained an `### Improved` block under `[Unreleased]`.
- `docs/AGENT_GUIDE.md`: current state, read order, work table, traps.
- `docs/RELEASE_9.9.0_PLAN.md`: status reads "in progress locally" and names the
  rotation deviation.
- `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`: a 2026-12-03 update header.
- `docs/CARD_FRAME_AND_HANDLES_PLAN.md`: status line only.

## What was verified, and what was not

- `npm run lint` exits 0 with only the three known Theme Creator colour warnings.
- `npm run validate` exits 0 and prints `ALL CHECKS PASSED`.
- Self review of `git diff`. It caught one overstated claim: the hit area is
  described as starting outside the corner, but the card frame has
  `overflow: hidden`, so the part outside the frame is clipped. The CHANGELOG and
  the CSS comment now say the grab area extends 6 px past the visible dot and the
  frame clips what sits outside it.
- The `security-review` skill found no high-confidence issue. The new CSS is
  built from constant strings and the radius is one of three literals.
- **Not done:** Electron was never launched this session. Nothing here was seen
  on screen. The owner is the first person to see these handles and selects.

## Test steps for the owner

1. `npm start`, then hover and drag every handle at 50%, 100% and 200% zoom.
   Check that a drag starting just outside the visible dot still resizes, and
   that the top and bottom edge bars are grabbable.
2. Cycle Settings, Appearance, Corner shape: Square, Soft, Round. No card should
   move and no board should rebuild.
3. Confirm an existing profile still reads Round, and a fresh profile starts on
   Soft.
4. Try Image card border with Hide image chrome both on and off.
5. Hold `Shift` and drag, to confirm free resize still works.

## Bugs noticed, deliberately not fixed

- `src/ui.js`, `loadSettings()`: `var migrated = (loaded._version || 1) !==
  SETTINGS_VERSION` runs after `migrateSettings()` has already written
  `_version`, so `migrated` is always false and a migration is never saved to
  disk. The migration re-applies in memory on every launch, so the visible
  behaviour is correct today, but it should be fixed before 9.9.0 ships. The fix
  is to compute the flag before calling `migrateSettings()`, or to have
  `migrateSettings()` return whether it changed anything.
- First paint uses the defaults, `soft`, before the settings IPC resolves, so an
  existing install can flash Round to Soft to Round at launch. Low risk, worth a
  guard once the migration fix lands.

## What remains for 9.9.0

Ordered, each one its own commit and its own check:

1. **Keymap (`docs/KEYBINDINGS_PLAN.md`, issue #31).** This is a hard gate. No
   9.9.0 tag or push until it passes. `src/shortcuts.js` is one hardcoded
   condition chain and must not gain another key. `src/commands.js` already has
   one registry, but only the Command Palette reads it. The work is
   `settings.keybindings`, canonical parse, conflict detection, an editor with
   per-row reset and reset all, and the help overlay and palette reading live
   bindings instead of their own copies of a label.
2. **Settings sections (3.4 in `docs/RELEASE_9.9.0_PLAN.md`).** Six sections with
   personalization merged into Appearance. The switcher is a header button that
   opens the list, because `#side-panel-content` is 260 px wide and six labelled
   tabs cannot fit. `settingsSection` is the new key, defaulting to `appearance`.
   Settings search has to switch section, then scroll and highlight the row.
3. **Picture inside the frame (3.3).** `Shift` plus double-click enters Adjust
   picture. `card.fit = {x, y, zoom}` as fractions. It touches export and the
   annotate eyedropper, so it gets its own review pass.
4. **Per-card corner override (3.2).** `card.corners` with `inherit`, `square`,
   `soft`, `round`, added to `buildFullCardRecord` and the load sanitiser. Not
   started.
5. **Release.** Version bump in `package.json`, `package-lock.json`,
   `KanvazBoards.VERSION`, the README build paths, the guide markers and the
   overview PDF, a CHANGELOG section, then tag. Only when the owner says push.

`package.json` is still 9.8.8. Nothing was committed. `git status` shows eight
modified files and one new one, this file.

## Blocked without a push

- Merging #29 (electron 45.5.0) and #28 (puppeteer-core), closing #21, deleting
  `redesign-v1` and the stale Dependabot branches. All of it needs a push, which
  the owner has forbidden for now.
- The macOS dmg, as above.

## Still held by the owner

- The UI/UX rework, the home page polish and the settings redesign. Settings gets
  small fixes only.
- The custom installer (`docs/INSTALLER_PLAN.md`), planned only.

## If you are the next agent

The owner asked for this explicitly: read every plan and its status, then report
before writing code. The shortest read that covers it:

1. `AGENTS.md`, then `docs/AGENT_GUIDE.md`.
2. `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md` (the audit index and maintenance
   queue), then `docs/RELEASE_9.9.0_PLAN.md`.
3. `docs/KEYBINDINGS_PLAN.md`, `docs/CARD_FRAME_AND_HANDLES_PLAN.md`,
   `docs/QNA_PLAN_2026-12-02.md`.
4. `docs/CROP_TOOL_PLAN.md`, `docs/OS_WIDGETS_PLAN.md`,
   `docs/AUTO_UPDATE_UX_PLAN.md`, `docs/THEMES_SPACING_AND_SETTINGS_PLAN.md`,
   `docs/ERROR_SYSTEM_PLAN.md`, `docs/SCRATCH_TOOL_ISLAND_PLAN.md`,
   `docs/3D_AND_UTILITIES_PLAN.md`, `docs/INSTALLER_PLAN.md`,
   `docs/STUDIO_TIER_PLAN.md` (parked, do not raise it).

Then report: what is shipped, what is in the working tree, what is gated, what
has an unanswered question, and what the owner still has to decide. Do not start
the UI/UX rework or the settings redesign. Do not push.
