# Release 9.9.0: the frame and settings release

*Status: in progress locally, not pushed, 2026-12-03. Reads on top of
`docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md` and promotes
`docs/CARD_FRAME_AND_HANDLES_PLAN.md` into a concrete release. Written
2026-12-02, the day 9.8.7 was published.*

*Done on `main`, unreleased: section 3.1 handles (corners are rounded squares,
edges are bars, 24px hit area, hover 1.25, drag 1.4) and section 3.2 corner shape
and image border (Square / Soft / Round, None / Hairline / Accent, one custom
property and one painted border). The 3.1 handles are square rather than rotated
22.5 degrees, because a slightly tilted square reads as a rendering glitch at small
sizes. Still not started: 3.3 picture inside the frame, 3.4 Settings sections, and
the 9.9.0 keymap gate (`docs/KEYBINDINGS_PLAN.md`). The 3.1 and 3.2 code was
written by the Codebuff agent on 2026-12-03 and is uncommitted; the session log is
`docs/SESSION_HANDOFF_2026-12-03.md`.*

## 1. Where the app stands

- 9.8.7 is published, marked Latest, with 19 assets. Issues #24, #25 and #27 are
  closed by it. #26 (crop) is the only issue still open.
- Open pull requests: #29 (electron 45.2.3 to 45.5.0) and #28 (puppeteer-core
  25.16.0 to 25.19.0). #21 is superseded by #28.
- Branch `redesign-v1` is fully merged into `main` and still exists. Fifteen
  Dependabot branches are stale, several for versions already merged.
- No automated UI tests exist. `npm run validate` covers syntax, lint, the board
  format round trip, the plugin loader and port maths. Every visual check is done
  by hand.

## 2. What 9.9.0 ships

One theme, the card frame. All three pieces were asked for with screenshots, and
all three touch the same element, so one test pass covers the whole release.

1. **Resize handles, redone** (H1 to H4 in the handles plan).
2. **Corner shape and image border** (F1 to F3), with Square, Soft and Round
   all available: existing boards keep Round, new installs get Soft.
3. **Picture inside the frame** (P1 and P2), in both Cover and Fit.
4. **Settings sections** (3b in the Q&A plan), one section per area, with
   personalization merged into Appearance. The panel is 260 px wide, so the
   switcher is a header button that opens the list, never six labelled tabs.

Why these and nothing else: they answer the three things the owner circled (tiny
points, beveled corners, "like Canva, Shift then double-click the picture"). They
also complete what 9.8.7 promised when `Shift` started freeing the frame, and they
are the foundation the crop tool (#26) needs.

Not in 9.9.0, and why:

| Item | Release | Reason |
|---|---|---|
| Crop (#26) | 9.12.0 | Needs the picture-in-frame data to exist first |
| OS widgets (W1 to W4) | 9.10.0 | Separate subsystem, separate test pass |
| Auto-update progress bar | 9.10.0 | Independent of the card, adds state to test |
| Theme strength and gallery | 9.10.0 | Needs token work across every theme |
| Scratch tool island | 9.11.0 | Toolbar restructure, unrelated |
| 3D capture-to-board | after 9.12.0 | Needs the 3D viewer polish first |

## 3. Work items and acceptance

### 3.1 Handles (H1 to H4)

- Visible handle 14 px minimum at 100% zoom, 22 px on large cards, clamped in
  screen space rather than container width.
- Invisible hit area 24 by 24 px, starting outside the card corner. Edge handles
  become 4 by 24 px bars instead of a single dot.
- Corner handles are rounded squares, 2 px radius, rotated 22.5 degrees, accent
  fill with a 2 px canvas ring. Hover scales 1.25, active drag 1.4.
- Cursor per direction, and `not-allowed` when the card cannot be resized (locked
  by MoodLock or presentation).
- Corner handles inset by the active corner radius so they sit on the visible edge.

Acceptance: at 50%, 100% and 200% zoom every handle is at least 14 px on screen;
a drag that starts on the hit area but outside the visible dot still resizes;
`Shift` still frees the frame; `Shift` plus double-click never starts a drag.

### 3.2 Corner shape and border (F1 to F3)

- `cardCorners` setting: Square (0), Soft (6, proposed default for new installs),
  Round (14, today). Injected as CSS in `applySettings()`, no card rebuild.
- `imageBorder` setting: None, Hairline (today), Accent. Kept as a painted border,
  never `outline`, so no card moves when it changes.
- Optional per-card `card.corners` (`inherit`, `square`, `soft`, `round`) for image
  and GIF cards, added to `buildFullCardRecord` and the load sanitiser.
- The selection ring and the 3D child radii follow the same value.
- Images stay clipped by the frame radius, which is what the released picture looks
  like today, so the square option really produces square corners.

Acceptance: switching Square to Soft to Round moves no card and rebuilds no board;
3D cards never keep a stale radius on one child; a square card gets a square
selection ring; `hideImageChrome` and the new border setting do not cancel each
other; reloading a board keeps the per-card value; an unknown value is dropped to
`inherit`.

### 3.3 Picture inside the frame (P1 and P2)

- `Shift` plus double-click an image or GIF card enters Adjust picture. Frame stays
  fixed, handles hide, an accent outline and a one-line hint appear.
- Drag pans the picture inside the frame, clamped so no empty edge shows in Cover.
  Scroll zooms between 1 and 4, anchored at the pointer.
- `Enter`, `Esc` or a click outside commits. Right-click offers Reset picture.
- Stored as `card.fit = { x, y, zoom }` in fractions of the picture's visible box.
  `x` and `y` in minus one to one, `zoom` in one to four.
- Applied as `object-position` plus a CSS `scale()`, so it stays cheap and
  non-destructive.
- Export must apply the same transform, or an exported board will not match the
  board. The annotate eyedropper must sample the adjusted pixel, not the original.

Acceptance: the frame never moves while adjusting; after a save and reload the
board looks the same; an export matches the board; the eyedropper on an adjusted
card picks the colour that is visible; a shared card shows the same adjust on every
board; a card with no `fit` field renders exactly as it does in 9.8.7.

### 3.4 Settings sections

- Six sections: Appearance (with personalization merged in), General, Canvas &
  Input, Files & Search, Plugins, Advanced. Contents are in
  `docs/QNA_PLAN_2026-12-02.md` section 3b.
- Appearance holds theme, corners, border, shadows, image chrome, animations,
  minimap, grid and preview quality.
- The switcher has to fit `#side-panel-content` at 260 px (`src/main.css:235`).
  The chosen form is a button in the header that opens the section list in the
  air: no reserved column, no second row, and it still works at phone width.
  Six labelled tabs are out, they cannot fit.
- `settingsSection` is one new key, defaulting to `appearance` when absent.
  `cardCorners` and `imageBorder` are the other two.
- Settings search must switch to the row's section, then scroll and highlight it
  smoothly, with no layout shift and no motion under reduced motion.
- The button is a `combobox` and the list a `listbox`: Down/Up, Enter, Escape.
  Every item has a visible label, so no icon is the only cue.
- The layout is verified in `demo/settings-redesign/index.html` and measured in
  `docs/SETTINGS_REDESIGN_LAYOUT.md` before the app code changes.

Acceptance: every current setting is reachable in exactly one section; a search
jump switches section and lands highlighted on a visible row; the list never
clips at 260 px; the remembered section survives a restart and falls back to
Appearance when unknown; the panel renders at 100% and 125% Windows scaling; no
`setting-row-` id changes.

### 3.5 Decisions this release needs answered

These block the code above, and the first two block each other, so answer them
together:

1. Default corner shape for new installs: `soft` (proposed) or keep `round`?
2. Is per-card corner override worth shipping in 9.9.0? Proposed: yes, it is one
   field and one sanitiser line.
3. Does `fit` apply in Fit (contain) as well as Cover? Proposed: both, with the
   pan clamped differently per mode.

Crop (#26) timing depends on one more answer, and it does not block 9.9.0: crop
should stay re-editable as fractions, not baked into the card's image data
(the crop plan's full argument). The owner has not confirmed that yet.

## 4. Order of work

Each step is its own commit and its own test pass. Nothing waits on a later step.

1. **Dependencies first.** Merge #29 (electron 45.5.0) and #28 (puppeteer-core),
   close #21, delete the fifteen stale Dependabot branches and `redesign-v1`, then
   run `npm run validate` on the rebased tree. Do this before any feature work so
   a dependency problem never hides inside a feature branch.
2. **Handles** (CSS only, no format change, the low-risk anchor for the release).
3. **Corners and border** (one new optional field, one setting pair).
4. **Settings sections** (layout only, no new keys; it touches `ui.js` and the
   settings search jump, so it gets its own commit and its own hand check at the
   whole 260 px panel width).
5. **Picture inside the frame** (the only step that touches export and annotate,
   so it gets its own review pass).
6. **Release** (version, changelog, tag, publish), only when the owner says
   push.

## 5. Changelog and release notes draft

```markdown
## [9.9.0] — 2026-12-XX — Larger resize handles, square corners, a picture that moves inside its frame, and Settings in tabs

### New
- **Corners you can choose.** Settings → Appearance → Corners: Square, Soft or
  Round. An image card can override it from Properties. Issue 25's follow-up.
- **Adjust the picture inside its frame.** Hold `Shift` and double-click an image
  or GIF, then drag to move the picture and scroll to zoom. The frame stays where
  it is. `Esc` finishes.

### Improved
- **Resize handles are bigger and easier to grab.** At least 14 px on screen at
  any zoom, with a 24 px grab area, edge bars instead of single dots, and a
  cursor for every direction.
- **Settings is split into sections.** Appearance, General, Canvas & Input,
  Files & Search, Plugins and Advanced, each one a click away instead of a long
  scroll. Personalization lives inside Appearance.
```

Release title follows the same shape as every release: `9.9.0 — Larger resize
handles, square corners, a picture that moves inside its frame, and Settings in
tabs`.

## 6. Release gates

Follow `docs/RELEASING.md` without shortcuts:

- Version in `package.json`, `package-lock.json`, `KanvazBoards.VERSION`, the
  README build paths, the guide index and every guide page marker, and the
  regenerated overview PDF.
- `npm run lint` (only the three known theme-creator colour warnings allowed) and
  `npm run validate` green locally.
- `npm audit --audit-level=high` green. The tar override already covers the
  current advisories; a new one is a release blocker, not a reason to lower the
  gate.
- Push, tag, wait for all jobs green, read the draft release in full, then publish
  as Latest.

## 7. After 9.9.0

| Release | Content |
|---|---|
| 9.9.1 | Fixes found while testing 9.9.0 |
| 9.10.0 | OS widgets (W4, then W1, W3, W2), auto-update progress bar, theme strength, the density switch, a searchable theme list and the settings gallery |
| 9.11.0 | Scratch tool island, theme gallery, error system polish |
| 9.12.0 | Crop (#26) built on the picture-in-frame data |
| Later | 3D capture-to-board, palette extraction, batch transform |

## 8a. Additions locked on 2026-12-02 evening

The owner added two things here and held the rest. #30 shipped early in 9.8.8;
#31 remains in this release. Write that into the release notes and the acceptance
list above without touching the frame work.

- **#30, help button — shipped in 9.8.8.** A small `?` beside the account button,
  tooltip "Keyboard shortcuts (?)", opening the same overlay. It reuses the
  existing overlay and adds no second help surface. `F1` stays in this release,
  added through the keymap rather than as another hardcoded key. Full plan in
  `docs/KEYBINDINGS_PLAN.md`.
- **#31, rebindable shortcuts.** Every app action gets a rebindable binding,
  conflict detection, per-row reset and reset all, with a keymap registry that the
  dispatcher, help overlay, Command Palette and Settings all read. This is a hard
  gate: no 9.9.0 push or tag until it passes. Full plan in
  `docs/KEYBINDINGS_PLAN.md`.

Held and not in 9.9.0, by the owner's instruction:

- The UI/UX rework, the home page polish and the settings redesign. Settings gets
  small fixes only, no redesign.
- The custom installer. Planned in `docs/INSTALLER_PLAN.md`, built in a later
  release.
- The shortcuts `?` and rebind patches are held in 9.9.0 itself, not earlier.

Issue #32 is tracked separately as the 9.8.8 patch in
`docs/RELEASE_9.8.8_PLAN.md` and may land before 9.9.0.

## 8. Open questions for this plan

1. Should the handles step and the corners step share one pull request, or stay
   two commits on `main`? Proposed: two commits, one release.
2. Does the release need a short GIF of Adjust picture in the release notes? The
   guide already embeds GIFs, so one 5 second capture would show it better than
   prose. Proposed: yes, in the guide's board page only.
3. Is #30 the next issue number for the OS widgets plan? #29 is a pull request, so
   the next issue is #30. The help button and rebindable shortcuts now occupy
   #30 and #31, so OS widgets move to a later number.
