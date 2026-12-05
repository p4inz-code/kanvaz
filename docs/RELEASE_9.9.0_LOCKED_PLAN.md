# Kanvaz 9.9.0: what is in it, and the designs to lock

*2026-12-05. The owner decided that official 9.9.0 waits until the items below are built, checked
and live-tested. Nothing is pushed to `main` or tagged until this plan is locked. Betas continue in
the beta lab so the owner can test each step.*

## The decisions

1. 9.9.0 holds: the island, drawing as a tool, the Doctor, the slim title bar and motion (all
   built), plus these still to build: select, move and rotate strokes, more shapes, rich text, the
   default key set with a classic preset, the Home Screen redesign, per-card overrides and adjust
   picture.
2. Everything that is an extra follows as patch releases: 3D engine quality, the 3D plugins, the
   2D plugins, theme packs.
3. Kanvaz stays a reference tool, not a 3D or paint package. Anything that goes deeper is a plugin
   that gives view-only, DCC-level views.
4. Design is locked from the previews in `demo/`, then ported. Nothing is ported unseen.

## Build order, with size and the one thing that must be true

| # | Item | Size | It is done when |
|---|---|---|---|
| 1 | Select and move strokes (#39) | M | Click a stroke with Select to pick it, Ctrl+click adds, drag moves, Delete removes, one undo step each, saved with the board |
| 2 | More shapes, fill and thickness (#42) | S | Triangle, diamond, star and polygon tools; a fill colour separate from the outline; a thickness slider |
| 3 | Rotate (#38) | M | A handle above the selection turns cards and strokes; Shift snaps to 15 degrees; the angle is saved and undoable |
| 4 | Rich text (#41) | L | Per-character size, colour, bold, italic, underline, bullets and checklists in a text card; plain text kept for search and export |
| 5 | Default keys and the classic preset | M | The standard set below is the default, the classic set is one click in Settings, nobody's own bindings are touched |
| 6 | Home Screen redesign | M | The design below, built from the real list of boards, nothing invented |
| 7 | Per-card title bar and corner overrides | S | A card can follow the global setting or override it, and old boards look identical |
| 8 | Adjust picture inside the frame | M | Shift + double-click a picture, drag it inside its frame, scroll to zoom, Enter confirms, Esc cancels, saved as crop values |

Each step ships to the beta lab on its own, with lint, validate, a live test in the real app, and a
guide page or change to it.

## Design 1: the Home Screen (the launcher)

Preview: `demo/home-redesign/index.html` (run the `repo-root` preview and open
`/demo/home-redesign/index.html`).

- Sidebar, places only: Home, All boards, Starred, Templates, Plugins. At the bottom: Kanvaz
  Doctor, Help and guide, and a status block (Up to date, the version, Check for updates).
- Main area, top to bottom: a greeting and one line, four quick-create buttons (New board is the
  filled one, then Open a file, Import pictures, From a template), Continue (the last board as a
  large card beside a "What's new" card), Recent boards (grid or list), Starred, Templates.
- Every section has a "..." menu: hide, move up, move down. The choice is saved with the profile.
- Real data only: boards come from the recent list, thumbnails from the saved board thumbnails,
  dates are real. An empty state replaces any section with nothing to show (a short sentence and a
  button), so the page never looks broken.
- Motion: sections rise in with the shared motion tokens, cards lift 2 px on hover. Off with the
  Animations switch or Windows Reduce motion.
- Simplicity rule: five sections at most, no section is required.

### Home design, version 2 (after a critique pass)

The first preview used gradient thumbnails, pill buttons and a hero card, which read as a template.
Version 2 is built like working software: a 40 px top row with search (Ctrl K), a 224 px sidebar with a
2 px active marker and counts, a 20 px title, 28 px controls on one 4 px grid, 6 px radii, 1 px
borders, no shadows except menus, real screenshots as thumbnails, and a dense sortable table of
recent boards (name, modified, cards, tags, star and a row menu). The accent is used only for the
primary button, the active marker, links and focus rings.

Critique findings that changed it:
- The colour strip drew the eye first. It is now 2 px at 55 percent opacity, still the creative touch
  from the Q&A but not a banner.
- Small grey text failed contrast in both themes. The secondary text colours were raised so they pass
  4.5 to 1 against their backgrounds.
- Table headers could not be sorted and rows had only a star. Headers are buttons with a sort mark,
  and each row has a "..." menu (open, rename, duplicate, show in folder, remove from list).
- Click targets are now 24 px or more, and every control has a visible keyboard focus ring.
- A light theme is in the preview so both can be judged.

Version 3 (owner's marks): the preview is now interactive and uses real assets (the Kanvaz logo, real
screenshots as thumbnails, the 14 real template names, the 4 official plugins with their real
descriptions). Cards, panels and thumbnails use "one sharp corner": the top-left corner is square and
the other three are rounded 9 px. Buttons and fields stay evenly rounded so they read as controls.
A switch at the bottom of the preview compares One sharp, Soft and Square. If it is locked, Notched
becomes a fourth value of the Corner shape setting and the Home Screen default; board cards in the
app keep Soft until the owner decides.

What works in the preview: search with arrow keys (Ctrl K or /), New board (Ctrl N) with a template
choice, Import pictures (real file picker, the first picture becomes the thumbnail), Open a file, star,
sort by name, date or cards, grid or list, tag filters, row menu (open, rename, duplicate, show in folder,
remove from the list), hide and restore sections, Templates, Plugins on/off, a Doctor run with a
Clean up repair, an update check, light and dark, and the corner switch.

What is deliberately not there: no greeting, no emoji, no gradient, no carousel, no onboarding tour.

## Design 2: default keys (industry-standard), and the classic preset

Rule: a key means what it means in the apps people already use (Figma, Photoshop, Blender,
Excalidraw), and a preset keeps today's keys. These are proposals to lock. Every one stays
rebindable and the registry test refuses clashes.

| Action | Standard default | Classic (today) |
|---|---|---|
| Select | `V` | `V` toggles box select |
| Hand | `H` | `Shift+H` |
| Pen | `B` | `D` then `1` |
| Highlighter | `Shift+B` | `2` while drawing |
| Line | `L` | `3` while drawing |
| Arrow | `A` | `4` while drawing |
| Rectangle | `R` | `5` while drawing |
| Ellipse | `O` | `6` while drawing |
| Eraser | `E` | `7` while drawing |
| Text | `T` | not a tool today |
| Note | `N` | none |
| Frame | `F` | none |
| Fit all | `Shift+1` | `F` |
| Zoom to selection | `Shift+2` | `Shift+F` |
| Zoom 100% | `Shift+0` | `0` |
| Annotate a card | `Shift+A` | `A` |
| Toggle theme | `Shift+T` | `L` |
| Layers panel | `Alt+2` | `Shift+L` |
| Properties | `Alt+1` | `E` |
| Show or hide tools tray | `Tab` focus keeps `Tab`; tray is `Shift+Tab` | `T` |

Everything else (save, open, undo, redo, copy, paste, duplicate, group, search, command palette,
view bookmarks 1 to 9) already matches common practice and does not change. A new Settings row,
Keyboard preset, offers Kanvaz standard and Kanvaz classic. Changing preset keeps any key you set
yourself. Existing installs stay on Classic until they choose, so an update never moves a key.

## Design 3: select, rotate and shapes

- Select tool: click a stroke to select it. A thin accent outline shows the selection and a bounding
  box with eight handles and one rotate handle above the top edge. Ctrl+click adds, box drag adds,
  Esc clears. The middle button keeps panning.
- Move: drag the box. Arrow keys nudge. Delete removes. Each is one undo step.
- Rotate: the handle above the box turns the selection around its centre. Shift snaps to 15
  degrees. Cards store `rot` in degrees, strokes rotate their points. Both are saved.
- Shapes: Rectangle, Ellipse, Triangle, Diamond, Star, Line, Arrow, plus fill, outline colour and
  thickness in a small style bar under the island while a shape tool or a stroke is selected.

## Design 4: rich text

- A text card edits in place with a small bar that appears above the selection: size, colour,
  Bold, Italic, Underline, bullet list, checklist. Ctrl+B, Ctrl+I, Ctrl+U work.
- Stored as runs of text with a few named styles, not raw HTML, and the plain text is kept as
  well so search, export and old versions of Kanvaz still read the card. Pasted formatting is
  cleaned to the same few styles.
- The reporter's reference is InfiniPaint's text tool. We borrow the idea of formatting a selected
  piece, not its code or look.

## Design 5: per-card overrides and adjust picture

- Properties, Look: Title bar (Follow the global setting, Show, Hide) and Corner radius (Follow
  the global setting, or a value). A card that follows the global setting changes when it changes.
- Adjust picture: Shift + double-click a picture (or the crop button, Adjust). The frame stays
  fixed and the picture moves inside it. Scroll zooms, Enter confirms, Esc cancels. The result is
  saved as the crop fractions that crop already uses, so one feature serves both.

## After 9.9.0, as patch releases

- 3D engine quality: PBR texture maps (albedo, normal, roughness, metalness, emissive), HDR
  environment lighting, soft shadows, tone mapping, wireframe and UV views, Draco, meshopt and KTX2
  decoders bundled so big files load offline, and a faster loader for large models. A material and
  texture inspector in Properties.
- 3D plugins, by category: "3D - Textures" (a texture workspace with channel isolate, tiling preview
  and a map list) and "3D - Animation" (clip list, scrubber, pose strip, bone view). Both give
  view-only, DCC-level views and never edit a model.
- 2D plugins, later: Animator theme pack (Onion Skin, Rotoscope, Cel, Noir), Palette and colour
  tools, Reference sheet and turntable, Sketch shapes pack.
- Plugin API upgrade first, so the above are possible: plugins can register a tray tool, key actions
  (so they appear in Keyboard settings), a Home section, and a theme. The four official plugins
  (AI Export, MCP Bridge, Template Maker and Manager, Theme Creator) are checked against it and
  upgraded where needed; the Theme Creator picks up the new theme fields and the island.
- Guide: every one of these ships with its guide page and a "Written for" line.

## Release rules for 9.9.0

1. Every visible string is read in the real running window. No sample data ships.
2. The installer audit passes on a clean runner, including anything new.
3. A board saved by 9.8.10 opens, draws, saves and reopens in 9.9.0.
4. Live test in the real app for every item above, in a scratch profile.
5. The owner tests the final beta, then says "official". Only then do `main`, the tag and the
   publish happen.

## Open points for the owner

1. Lock or change the Home Screen preview and the default key table.
2. Which key should hide the tool tray under the standard set (proposed `Shift+Tab`)?
3. Should the island get a "dock to bottom" option in 9.9.0 or later (a Figma complaint)?
