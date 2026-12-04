# Kanvaz 9.9.0: the final plan

*Written 2026-12-05 from the owner's decisions. This replaces the scope sections of
`RELEASE_9.9.0_MASTER_PLAN.md` where they differ. Nothing here is built unless it says so.*

## Decisions the owner has made

1. Scratch Board and Board View become one. There is no separate Scratch mode afterwards.
   Drawing is a tool inside Board View.
2. The toolbar is the floating island from the redesign preview. Every tool lives in it.
3. The Launcher is the Home Screen. It gets "Check for updates", "What's new" and "Open Doctor".
4. The Doctor is part of the app and is found from the Command Palette, Settings, the Help
   menu and (after a crash loop) on its own.
5. Design is done one screen at a time from the owner's screenshots and remarks, prototyped in
   `demo/` first and only ported to `src/` after "go".
6. Everything that ships is checked in the real running window. No demo data ships, ever (the
   9.8.9 setup window did, and `npm run validate` now guards that part).

### Added on 2026-12-05 after the owner marked up the preview

7. The island has a `>` slider. Closed, it shows modes, zoom, fit and adjust picture. Open, it
   slides out every tool: Select, Hand, Note, Picture, Frame, then Pen, Highlighter, Eraser (Line,
   Arrow, Rectangle and Ellipse follow). Draw tools in the island replace the separate Scratch
   mode, and the left rail keeps only Settings. The preview shows this working.
8. Only two modes remain: Board and Map.
9. Four themes are built in: Dark, Light, Neutral Grey and Light Table. Every other theme
   (the four animator themes Onion Skin, Rotoscope, Cel and Noir, and anything new) ships as a
   theme pack or a plugin after the release.
10. Default shortcuts will follow industry standards (Figma, Photoshop, Blender, Maya and
    Premiere habits where they agree), each one still rebindable in Settings. That is a pass of
    its own after the merge, so the defaults change once, not twice.
11. The guide website is updated in the same change as the feature, and each page says which
    version it was written for. Small things count: every setting, every menu entry, every key.

## Already built and in the beta lab (9.9.0-beta.3)

- Bigger resize handles, corner shape (Soft, Round, Square), image border (None, Hairline, Accent).
- Every keyboard key rebindable, in Settings, with conflict refusal and reset.
- Trackpad: two-finger scroll pans, pinch zooms, the wheel zooms, a setting to go back.
- Export board or selection as PDF.
- Strokes already undo and redo (since 9.5.2; the old notes saying otherwise are corrected).
- Crop, the new Windows setup window, the 9.8.10 installer fixes.

## What the redesign preview does that Kanvaz does not yet

| Area | Kanvaz today | Redesign | Change needed |
|---|---|---|---|
| Top | One title strip holding File actions, zoom, undo and the Board, Map, Scratch switch | Slim title bar (name, update pill, a few icons) | Move File actions into a menu and the Command Palette, keep undo and redo reachable |
| Tools | Left rail opens panels; there are no tools to pick | Floating island with Select, Hand, Note, Picture, Frame, Draw, zoom, fit, adjust picture | New component, built once, owned by `src/island.js` |
| Modes | Board, Map, Scratch | Board and Map; drawing is a tool | Merge Scratch (the plan below) |
| Panels | Left, one section at a time | Right side panel, five tabs, floating, Ctrl+B | Move and restyle; a setting for the side is an open choice |
| Canvas | Fills the area | Rounded floating surface with a margin, Tab hides every panel | Layout change in `main.css` and `canvas.js` sizing |
| Cards | Footer chrome, handles now bigger | Title bar one global setting, per card override; corner radius global, per card override | Add the two per card overrides |
| Adjust picture | Not there | Shift + double-click, drag the picture inside its frame, scroll to zoom | New card feature, plan in the card frame section |
| Numbers | Typed | Drag a number to scrub it, Shift fine, Ctrl coarse | Properties panel only |
| Themes | Dark, Light, plugin themes | Eight themes | Decide which ship (open question 3 in the redesign plan) |
| Panel background | None | Picture or GIF behind panels, auto readability | Later release unless the owner says otherwise |

## Merging Scratch into Board

This is the largest piece of 9.9.0. Order matters, and each step ships to the beta lab.

1. Island component with Select, Hand, Note, Picture, Frame, zoom, fit. The toolbar buttons that
   are duplicated today stay until the island is approved, then go.
2. Draw tool group in the island: Pen, Highlighter, Line, Arrow, Rectangle, Ellipse, Eraser,
   colour, size. Strokes stay in world coordinates as they are now.
3. Stroke layer hosted in Board View. It starts on Select, so the first click on a picture still
   selects it.
4. The Scratch background (ruled, plain, grid) becomes a Board background choice in Settings.
5. Remove the Scratch button and `scratch` mode switch. Old boards that were saved in Scratch
   open in Board with their strokes intact.
6. Keys through the keymap, no hardcoded key:
   - `D` arms Draw (Pen). While drawing, `1` to `7` pick a tool, `V` or `Esc` returns to Select.
   - `1` to `9` keep recalling view bookmarks when you are not drawing.
7. Live test on Windows at 100 and 125 percent: draw, select, pan, zoom, undo, export, save and
   reopen, and open a board saved by 9.8.10.

Risk: the number keys and `Esc` change meaning by state. The dispatcher already resolves by
state, so the rule is written in the registry, not in `if` chains.

## Settings, organized

Today the list grows by adding rows to whichever section was nearest. The new order groups by
what a person is trying to do, and every row stays reachable by search.

1. Appearance: theme, accent, card corners, image border, card shadows, title bar, grid lines
   and style, minimap, animations, reduce motion, preview quality, board background (new, from
   Scratch).
2. Canvas and input: scroll gesture, left-drag pans, Ctrl-drag zoom, snap to grid and increment,
   double-click creates note, auto-hide toolbar, always on top, drawing defaults (colour, size).
3. Files and boards: autosave interval, default card width, confirm before delete, Home Screen
   on startup, Smart Search, Blender path.
4. Keyboard: every shortcut with its key, conflicts and reset (built).
5. Plugins and themes: installed, official, browse.
6. Advanced and support: Doctor, safe mode, open data folder, export or import settings,
   report an issue, About.

No row is removed. A row only moves. Section names and the search index are updated together,
and a test checks that every row in the list is in the search index.

## Doctor and Launcher in the app

- Launcher is the Home Screen. Add Check for updates, What's new, Open Doctor.
- Doctor window, found from: Command Palette ("Kanvaz Doctor", also "repair", "problem"),
  Settings Advanced and support, the Help menu (the `?` button becomes a small menu, the `?` key
  still opens shortcuts), a Start Menu shortcut for when the app will not open, and an offer
  after a crash loop. The engine and its tests already exist (`src/doctor-engine.js`).
- The Doctor window is prototyped in `demo/` first.

## Feature list for 9.9.0, in build order

| # | Feature | Status | Size |
|---|---|---|---|
| 1 | Card frame (handles, corners, image border) | in beta | done |
| 2 | Rebindable keys | in beta | done |
| 3 | Trackpad scroll and pinch | in beta | done |
| 4 | Export as PDF | in beta | done |
| 5 | Settings reorganized (above) | planned | S |
| 6 | Doctor window and entry points, Home Screen as Launcher | planned, needs demo and "go" | M |
| 7 | Island toolbar | needs owner remarks on the preview | L |
| 8 | Scratch merged into Board | planned, after 7 | L |
| 9 | Per card title bar and corner overrides | planned | S |
| 10 | Adjust picture inside the frame | planned | M |

Items 7 to 10 are the design part. If they are not all ready and checked, 9.9.0 ships with
items 1 to 6 and the rest moves to 9.9.1 and 9.10.0. Nothing half built ships.

## Not in 9.9.0

Rotate (#38), move strokes (#39), more shapes (#42), rich text (#41), keep card size after crop
as a setting, Obsidian canvas export, panel background pictures, signing. Each has an issue or a
note and a place in the queue.

## What would stop the release

- Any value in a window or page that was not measured or read from the real app.
- A rebindable key that still fires on its old binding, or an action with no binding and no way
  to set one.
- A board saved by 9.8.10 that does not open, draw, save and reopen in 9.9.0.
- The installer audit failing, or the installer audit not covering anything new in setup.

## After 9.9.0

1. Theme packs. The Animator pack (Onion Skin, Rotoscope, Cel, Noir) as a plugin with a one-click
   install from Browse Official Plugins, then a Studio pack. A pack is a plugin, so it needs no
   change to the app and can be updated on its own.
2. Industry-standard default keys, with a migration so nobody's own bindings are touched. The
   old defaults stay available in a "Kanvaz classic" preset.
3. Draw tools beyond the first three: Line, Arrow, Rectangle, Ellipse, then select and move strokes
   (#39), rotate (#38), more shapes with fill and thickness (#42).
4. Rich text (#41), with Infinipaint's text tool as the reference the reporter named.
5. Crop option to keep the card size (Settings), video crop if Chromium allows it cleanly.
6. Panel background picture, if the owner wants it, with the readability check from the preview.
7. Installer: updating from an older version through the updater in the audit, cancel mid-install
   and full-disk cases, the uninstall window, then signing when funded.
8. Obsidian canvas export, Android is out of scope (desktop only).

## Guide website, what must change with 9.9.0

| Page | Change |
|---|---|
| settings | Rewritten for the new groups, corner shape, image border, scroll gesture, Keyboard (done) |
| shortcuts | Rebinding note (done); full table regenerated from the registry at release |
| board-view | Trackpad row (done); the island and draw tools when they ship |
| import-export | Export as PDF (done) |
| scratch-board | Replaced by a "Drawing on the board" page when the merge ships; the old page redirects |
| quick-start, features, faq, glossary, cookbook, task-tracker, index | Remove "Scratch mode" wording when the merge ships |
| installation | Setup window and classic installer (done in 9.8.10) |
| a new Doctor page | Written with the Doctor window |
| side-panel | Right side and Ctrl+B when the redesign ships |
| plugins | Theme packs and how a theme plugin is made |
| every page | "Written for Kanvaz X" line updated only after the page is checked against the app |
