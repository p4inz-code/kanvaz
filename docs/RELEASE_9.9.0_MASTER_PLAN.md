# Part 2 master plan: the frame, Settings, keys, themes and motion

*Written 2026-12-03 after the owner's break, and re-labelled the same day. The
owner split the work in two. Part 1 (the custom installer, the update backend,
the Kanvaz Doctor and support) goes first and is in
`docs/PART1_SETUP_UPDATES_DOCTOR_PLAN.md`. This file is Part 2. If Part 1 takes
9.9.0, Part 2 becomes 9.10.0 and the later releases in
`docs/RELEASE_9.9.0_PLAN.md` move up one. The file keeps its old name so links
still work. It folds the asks from 2026-12-03 into that plan and the plans it
links. Nothing here is pushed. Plans are Q&A documents, so every open decision is
written down at the end instead of guessed.*

## Built ahead of the designs, 2026-12-04

Engine work that needs no UI design is built, tested and in `npm run validate`.
None of it is wired into the app yet, so nothing a user sees has changed.

| Piece | File | Test |
|---|---|---|
| Rebindable keys: registry of 70+ actions, parser, Caps Lock safe matcher, conflicts, rebind, reset, text-field guard | `src/keymap.js` | `test/keymap-test.js` |
| Update manifest (`update.json`) validator, version compare, offer decision, update state machine with a mandatory pre-update snapshot | `src/update-model.js` | `test/update-model-test.js` |
| Doctor: seven checks, two repairs, crash-loop guard, `--safe-mode` and `--doctor` flags, redacted support report, prefilled issue and mail links | `src/doctor-engine.js` | `test/doctor-engine-test.js` |

Still to do for each: `shortcuts.js` reads the keymap instead of its if-chain (hand
test on Windows at 100 and 125 percent), `main.js` feeds real events into the update
state machine and hosts a real `update.json`, and the Doctor window and Help menu
draw the engine's results. The Doctor never deletes `autosave.kanvaz.tmp`, because
it can hold unsaved work.

Issue 36 (draw on the board as an optional setting) has its own plan:
`docs/COMBINED_DRAW_MODE_PLAN.md`. It needs stroke undo first.

## Owner decisions, 2026-12-03

1. One big 9.9.0. Take more time, ship once, make it the best release so far.
   Part 1 and Part 2 therefore ship together in 9.9.0, built in the order in
   section 4. This replaces the earlier idea of a 9.8.9 patch and of a 9.10.0
   for Part 2.
2. One setting hides the name bar on every card. Decided: Show or Hide, on every
   card type, and the image border setting goes.
3. Handles take their reference from Figma (see 2.1).
4. Themes are chosen for 2D artists, VFX artists and animators, and the panels
   can use an image or a GIF as their background instead of a color, with the
   canvas excluded (see 2.7 and 2.7b).
5. Adjust picture works like Canva, and `Shift` plus double-click starts it
   (see 2.6). The designer's call on the rest.
6. The macOS dmg for 9.8.8 is rebuilt when the owner says go.

## 0. Housekeeping, done first

| Item | State |
|---|---|
| Merge #29 (Electron 45.5.0) | Done. Booted the app on 45.5.0: cards, Map View and MoodLock work |
| Merge #28 (puppeteer-core 25.19.0) | Done |
| Close #21 | Done, superseded by #28 |
| Dependabot branches | Gone, deleted with the merges |
| Delete `redesign-v1` | Blocked by the permission check. It is 0 commits ahead of `main` |
| Delete `claude/gifted-payne-e9b05f` | Blocked. It holds nothing `main` lacks except `ship.bat` and `test/version-check.js`, both removed on purpose in 9.8.0 |
| Settings loading fixes | Done locally: the Home Screen waits for saved settings, the migration flag is computed before migrating, the default corner shape no longer paints before settings load |
| macOS build missing from 9.8.8 | Open. See section 3 |
| Release rule | Open. Add to `docs/RELEASING.md`: never publish while any build leg or `verify-release` is red, skipped or cancelled |

To delete the two branches yourself:

```bash
git push origin --delete redesign-v1 claude/gifted-payne-e9b05f
```

## 1. One release

The owner chose one big 9.9.0, shipped once. That is the right call for a
release this large, because Part 1 (setup, updates, Doctor) and Part 2 (the card
frame, Settings, keys, themes, motion) reach every user on first launch, and a
half-finished first launch is worse than a late one. The cost is time: the order
in section 4 is long, and each step has its own test pass. No date is promised.
A release candidate build goes to the owner for hand testing before anything is
tagged.

## 2. The items

Sizes: S is a few hours, M is a long session, L is more than one.

### 2.1 Neat handles, Figma style (S to M)

The owner said they are too big and too long, and asked for Figma as the
reference. Live test on 2026-12-03 found more: the card frame clips each corner
handle to a quarter square, a drag from the exact corner or outside does nothing,
and the edge handles are short ticks pointing inward.

What Figma does, from its behavior (public sources describe the hit areas but
not exact pixel sizes, so the sizes below are a proposal, not a measurement):
small square corner handles, no visible handles on the edges, a thin selection
outline, an invisible grab strip along each whole edge, a handle that disappears
on a very small object, and corner handles that resize along both axes.

- Corner mark: about 8 px square, canvas-colored fill, 1 px accent outline,
  slight radius. Sits on the corner and is never clipped.
- Edges: no visible mark. The whole edge is a 10 px invisible grab strip with the
  right resize cursor. A short accent line lights up along the edge on hover, so
  people can see what they are about to drag.
- Selection outline: 1 px accent line, same radius as the card.
- Very small cards: marks hide below about 24 px on screen, but the edges stay
  grabbable.
- Motion: fade in over 120 ms, a 1.15 scale on hover, no bounce.
- Cursor per direction, `not-allowed` when the card cannot resize.

Acceptance: at 50, 100 and 200 percent zoom a drag that starts anywhere on a
grab area resizes; `Shift` still frees the frame; nothing is clipped; 3D and
video cards behave the same.

### 2.2 One setting for the name bar (S to M)

Decided by the owner: one setting hides the name bar (the title, the tags and the
type badge) on every card, so no card keeps a strip of wasted space.

- `Card title bar`: Show or Hide, applied to every card type. It replaces the
  image-only toggle from 9.8.7 and the border choice added locally on 2026-12-03,
  so the image border setting is removed.
- Migration: a profile that had the image toggle on gets Hide on every card only
  if the owner confirms it. Safer default: it keeps its current look through a
  hidden `titleBarImagesOnly` flag until the person changes the setting.
- Hiding gives the space back. Each card type (image, GIF, video, audio, 3D, PDF,
  note, text, URL, file, color) is checked for what its bar holds and where the
  content resizes into the freed space. The name stays reachable from Properties,
  the Layers panel and a tooltip on hover, so a hidden bar never means a lost
  name.
- Applied as injected CSS, never a card rebuild.

Acceptance: switching the setting moves no card and rebuilds no board; every card
type reclaims the space; the name is still findable; existing profiles keep their
current look.

### 2.3 Per-card corner override (S)

`card.corners` with inherit, square, soft, round for image and GIF cards. Goes in
`buildFullCardRecord` and the load sanitizer, unknown values drop to inherit.
The global setting stays. Acceptance is in `docs/RELEASE_9.9.0_PLAN.md` 3.2.

### 2.4 Settings that really work, and a proper Settings layout (M)

Engine check done 2026-12-03: all 24 controls change their setting through the
real panel, all 21 effects tested work, and settings survive a restart. The
Home Screen "off" bug is a startup race, now gated, still to be seen on a slow
start.

Still to do:

- Six sections (Appearance, General, Canvas and Input, Files and Search, Plugins,
  Advanced), reached from a header button because the panel is 260 px wide.
- Search switches section, scrolls and highlights the row.
- One row, one control, one plain label; no setting appears twice.
- A "Reset this section" link per section.
- A live test script for every setting stays in `test/` so this never silently
  breaks again. Today the tests are throwaway.

### 2.5 Rebindable keys, the hard gate (L)

Unchanged from `docs/KEYBINDINGS_PLAN.md`. Registry, matcher with a Node test,
dispatcher rewrite, Scratch and Map View keys moved out of `canvas.js`, help
overlay and Command Palette reading live bindings, Settings editor with
conflicts and reset, `F1`. No 9.9.0 push until the five gate conditions pass.
This is the largest piece and the one most likely to break something, so it goes
in early, with the full hand test on Windows at 100 and 125 percent.

### 2.6 Picture inside the frame, Canva style (M to L)

`Shift` plus double-click an image or GIF enters Adjust picture, the way Canva
does it: the frame stays put, the picture moves inside it.

- The part of the picture outside the frame shows dimmed, as a window cut in a
  darkened sheet. That is the mask look.
- Drag pans with a short ease. Scroll zooms 1 to 4 around the pointer. A thin
  rule-of-thirds grid shows while you move and fades out.
- The frame gets small corner handles in the same Figma style as 2.1, so the
  frame can be resized while adjusting.
- A one-line hint pill: Drag to move, scroll to zoom, Enter to finish.
- `Enter`, `Esc` or a click outside commits. Right-click offers Reset picture.
- Stored as `card.fit = { x, y, zoom }`, fractions only, non-destructive. A card
  without `fit` renders exactly as in 9.8.8.
- Export and the annotate eyedropper use the same transform. A shared card shows
  the same adjust on every board.
- Crop (#26) stays 9.12.0 and builds on this data.

### 2.7 More built-in themes, for artists who animate (M)

Only Dark and Light are built in today; everything else comes from the Theme
Creator plugin through `registerTheme`. The new built-ins are chosen for 2D
artists, VFX artists and animators: neutral surfaces that do not tint the colors
of the reference, and a couple of warmer ones for long sessions.

Each is a complete token set, checked at every card type, Map View, Scratch Board
and the Settings panel. Rules: every theme passes a contrast check for text and
for the selection ring; no surface is pure black or pure white except the OLED
theme; the theme list shows a swatch beside each name.

The final list is the owner's pick (see section 6).

### 2.7b Panel backgrounds: an image or a GIF instead of a color (M to L)

The owner asked for peak customization: the panels can use an image or a GIF as
their background instead of a flat color, with the canvas left out so references
are never tinted.

- Setting: Appearance, Panel background. None (theme color), Image, or GIF.
- Where it applies: titlebar, toolbar, left rail and side panel, status bar. Not
  the canvas, not cards, not the 3D viewer. Home Screen is a question for the
  owner.
- Controls: choose a file (png, jpg, webp, gif), fit (cover, contain, tile),
  position, dim 0 to 80 percent, blur 0 to 20 px, and a panel tint so text stays
  readable. A readability check measures the picture and raises the dim on its
  own when text would fail contrast, and says so.
- GIF care: pauses when Kanvaz is in the background, on battery saver, or when the
  person asks for reduced motion (first frame only), with a Static only switch.
- Storage: the file is copied into the profile's `backgrounds/` folder so moving
  the original never breaks it. Limits: 8 MB for an image, 15 MB for a GIF, 4096
  px on the long side. The file type is checked by its first bytes, not its name.
  Nothing is uploaded. It travels with a profile export but never inside a board
  file.
- A theme can ship a default background, but the setting is separate, so it works
  with every theme.

Acceptance: switching it never moves or rebuilds a card; the canvas stays clean at
any dim value; a 15 MB GIF does not lower the canvas frame rate on a 50 card
board (measured with the FPS overlay); a broken or deleted file falls back to the
theme color with one quiet message.

### 2.8 Simpler UI and subtle motion (M, with a hard limit)

The owner held the big UI/UX rework earlier and asked for polish now. To keep
this from turning into an open-ended redesign, it is a motion and spacing pass,
not new layouts.

- Motion tokens: 120 ms for hover and press, 180 ms for panels and menus, 260 ms
  for entrances. One easing curve for everything, `cubic-bezier(.2, .7, .2, 1)`.
  Only `transform` and `opacity` animate, so nothing reflows.
- Where: panel open and close, menus and tooltips, toasts, card create (scale
  from 0.96) and delete (fade), selection ring, the new handles, button press,
  tab and section switches, Home Screen entrance.
- Simpler: fewer borders (rely on spacing and surface tone), consistent 8 px
  rhythm, one icon weight, quieter secondary text.
- `prefers-reduced-motion` turns it all off, and the existing Animations setting
  still wins.
- Every change is checked with a screenshot, dark and light, before it stays.

### 2.9 Release and CI (S)

- All build legs, including macOS, plus `verify-release` must be green before the
  draft is published. 9.8.8 broke this rule.
- If the macOS runner does not start, wait or re-run it. Do not publish without it.
- `package.json` and the other version spots, the changelog, the guide markers,
  the overview PDF, the landing page numbers.

### 2.10 Quick mode switching and a modes setting (S to M)

Prompted by issue 36 on 2026-12-03. Board, Map and Scratch stay three separate
modes. What changes is how fast a person moves between them.

- Today only Map has a key (`M`). Nothing on the keyboard enters Scratch, and the
  only way out of Scratch is the Board button, or `M` twice.
- Add three commands: Go to Board, Go to Map, Go to Scratch, and one command that
  cycles through the modes the person uses. Proposed defaults are `Shift+1`,
  `Shift+2`, `Shift+3` and a cycle key, to be checked against every existing
  binding first (plain `1` to `9` jump to view bookmarks, `Ctrl+1` to `9` save
  them, and `1` to `7` pick drawing tools inside Scratch).
- All four go into the keymap registry (2.5), so they can be rebound.
- A setting, "Modes I use", under Settings, Canvas. Each mode can be switched off,
  and the switch buttons and the cycle key skip a mode that is off. At least one
  mode stays on.
- Also found while answering issue 37: the auto-hide toolbar could not be clicked
  while a drawing tool was armed, because the Scratch stroke layer sat above it.
  Fixed locally with `isolation: isolate` on `#canvas-container`, not yet checked
  live.

Not in scope: merging the modes, or drawing and arranging cards with the same
mouse at once. The mouse means different things in each mode on purpose.

## 3. The macOS dmg for 9.8.8

The build never got a runner and was cancelled; the release went out without a
dmg or `latest-mac.yml`. Mac users cannot get 9.8.8 and the Mac updater has no
file to read. The owner said to fix it, but only when he says go. Plan: re-run the
macOS job against a draft copy of 9.8.8, check the dmg and its checksum, attach
both and `latest-mac.yml`, then remove the macOS note from the release body.

## 4. Order of work

One release, so the order matters. Part 1 goes first because it changes how
people install, update and recover; Part 2 then lands on a solid base.

Part 1, in `docs/PART1_SETUP_UPDATES_DOCTOR_PLAN.md`:

1. Pipeline hardening, so nothing publishes while a platform is missing.
2. Update state machine, pill, dialog, manifest and pre-update snapshot.
3. Doctor checks, repair engine, safe mode and crash-loop guard.
4. Doctor window, Help and support menu, About, error toasts.
5. Installer pages and the first-run window. The preview comes first
   (`demo/installer/`), the owner tests it, the design is refined, and the route
   (A plus B, or C) is confirmed before any installer code is written.

Part 2, this file:

6. Housekeeping fixes already made (settings loading).
7. Handles (2.1), the title bar setting (2.2), per-card corners (2.3).
8. Settings layout (2.4).
9. Rebindable keys, the gate (2.5).
10. Picture inside the frame (2.6).
11. Themes (2.7) and panel backgrounds (2.7b).
12. Quick mode switching and the modes setting (2.10), after the keymap gate.
13. Motion and polish (2.8), last, so it applies to the final UI and is checked once.
14. Release candidate to the owner, hand test, then tag and publish (2.9).

Each step: `npm run lint`, `npm run validate`, a live test in a scratch profile,
screenshots in dark and light, and the plan updated before the next step.

## 5. The custom installer

It moved into Part 1 and ships in the same 9.9.0. See
`docs/PART1_SETUP_UPDATES_DOCTOR_PLAN.md`, section 2. The reference image the
owner attached is still not in the repository and must be shared again before the
setup and first-run window are designed.

## Process rule: design in a web preview first

Decided by the owner on 2026-12-03. Every UI and UX design change, in either part,
is built first as a browser preview in `demo/`, shown to the owner, and only
implemented in `src/` after the owner says go. A preview is a design reference,
not shipped code, and it uses real screenshots of the app for scale. This covers
handles, the title bar setting, Adjust picture, themes, panel backgrounds, the
Settings layout, the setup pages, the first-run window, the Doctor window and the
Help and support menu.

## 6. Decisions made, and what is still open

Answered by the owner on 2026-12-03:

| Question | Answer |
|---|---|
| Release shape | One big 9.9.0, shipped once, both parts |
| Title bar | One setting, applied to every card |
| Title bar migration | People who hid image titles keep their look until they change the setting |
| Handles | Figma style: small corner squares, invisible edge grab strips with a hover line |
| Themes | The animator set: Neutral Grey, Light Table, Onion Skin, Rotoscope, Cel, Noir |
| Panel backgrounds | An image or GIF on every panel and piece of chrome except the canvas, previewed in the web demo first |
| Adjust picture | Canva style, `Shift` plus double-click, designer's call on the rest |
| macOS 9.8.8 | Fix when the owner says go |

Still open:

1. The panel background web preview, to be reviewed by the owner (the first
   preview to build).
2. Whether Home Screen takes the background: the owner said everywhere except the
   canvas, so yes unless the preview shows a problem.
3. Exact token values for the six themes, settled in the web preview.
4. Whether the 9.8.8 macOS rebuild goes ahead before or during 9.9.0.
