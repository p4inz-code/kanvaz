# Screens: what is designed and what is still to draw

*2026-12-06. Counted from the code (`src/index.html`, `ui.js`, `app-ui.js`, `boards.js`, `sidepanel.js`, `profiles.js`, `commands.js`, `plugin-loader.js`) and the running app. Plan only.*

## A. Designed and approved (11)

File window, our own controls and menus, colour picker, update card and Updating screen, select/rotate/shapes/style bar/crop bar, island editor and the panel key, rich text bar, Doctor window, Settings window (and its catalogue), Home v3, setup window and launcher (`demo/installer`, v5).

## B. Drawn, waiting for the owner's pick (2)

Radial right-click menu (four chosen from the beta lab vote: pie, two rings, tick dial, card centre, see `demo/radial-menu/final.html`), frames that earn their place (plan written, no drawing yet).

## B2. Drawn 2026-12-06, waiting for the owner's approval (7)

About, Profiles, Plugin discovery, Plugin permissions, Templates, Boards, Shortcuts. See `demo/screens-high/index.html`. All use the parts, the one sharp corner, Lucide icons and the three-layer shadow. Every value on the page is sample content.

Version 2 of the same seven, mixing SaaS clarity with digital content creation habits (Blender preferences, add-ons and keymap editor, Houdini desktops, Bridge and Eagle asset browsers): `demo/screens-dcc/index.html`. Version 1 stays at `demo/screens-high` for comparison.

Version 3, clean and standard, one main action per screen and far fewer controls: `demo/screens-clean/index.html`. Proposed default. See `INDUSTRY_STANDARD_CHECKLIST.md`.

## B3. Redrawn 2026-12-06 in the simplified hairline look, ready to build (13)

About, Profiles, Plugins, Plugin permission, Templates, Boards, Shortcuts, Command palette, Export, First run, Recovery, Crop and the calm Messages. See `demo/final-screens/index.html` and `IMPLEMENTATION_SPEC_9.9.1.md`. These replace the three earlier versions.

## C. Not drawn yet: needs a design before it is built (12 left of 19)

| # | Screen | Where it lives today | What is wrong or missing | Priority |
|---|---|---|---|---|
| 1 | **About** | `showAbout` | New text but the old card. Needs the same dialog look, version, links, "what's new", credits to Rad and Gabriel | High |
| 2 | **Profiles** | account menu and `showManageProfilesDialog` | Create, rename, photo, switch (relaunches the app), delete. Dated list, no preview of what a profile holds | High |
| 3 | **Plugin discovery** | Settings, Plugins, and `showOfficialPluginsBrowser` | A plain list. Needs a real catalogue: cards with what it does, permissions in plain words, install, enable, update, remove, and a place to find community plugins | High |
| 4 | **Plugin approval and permissions** | message box | Now our own box but unstyled for the permission list. Needs a clear "this plugin can" list | High |
| 5 | **Templates browser** | Home, Templates, Browse all | Text cards, no previews on some. Needs thumbnails, search, tags | High |
| 6 | **Boards list** | Home, Boards | Recent boards only as rows. Needs thumbnails, sort, folders, search | High |
| 7 | **Shortcuts** | `showShortcuts` | Three narrow columns. One searchable list with Change on each row (the key editor) | High |
| 8 | **Command palette** | `commands.js` | Old list. Recent first, icons, key hints, groups | Medium |
| 9 | **Export picker and export form** | `showExportPicker`, `dialog-export-form` | Plain form. Needs a preview, size, format tiles, scope (board, selection, frame) | Medium |
| 10 | **First-run screen** | `showFirstRunIfNeeded` | Key choice only. Needs the welcome that picks look, keys and Home setting once | Medium |
| 11 | **Recovery and save-conflict dialogs** | `showRecoveryDialog`, `showSaveConflictDialog` | Words only. Show what is being recovered, thumbnails, times | Medium |
| 12 | **Crop dialog** | `crop-dialog.js` | Has handles. Needs size boxes, aspect choices, the grid, the new look | Medium |
| 13 | **Search bar and results** | `showSearchBar` | Works, plain. Results grouped by card type with previews | Medium |
| 14 | **Presentation mode and MoodLock** | badges and overlays | Minimal controls. Needs a clear exit, slide strip, frame-by-frame (with frames) | Medium |
| 15 | **Map view and Inspector** | `map-view.js`, `inspector.js` | Old chrome and a dense connections panel | Medium |
| 16 | **Annotation toolbar** | `annotate.js` | Own look, not the new parts. Same style bar as shapes | Medium |
| 17 | **Card media controls** | video, audio, 3D, PDF toolbars | Each card type has its own controls look. One floating control bar style | Medium |
| 18 | **Link warning, prompts, generic dialogs** | `confirmExternalLink`, `showPrompt`, `showDialog` | Old dialog box. All move to the one dialog helper | Low |
| 19 | **Toasts, tooltips, empty states, status bar, minimap** | many | Old look and uneven copy | Low |

## D. Built but needs the new look applied (covered by the polish programme)

Properties, Layers, Tasks, cards and badges, the island and title bar, context menus, Doctor (rebuild from the lock board design), update card (check against the dialog helper).

## E. Plugin windows (each plugin has its own screen)

Theme Creator, Template Maker, AI Export, MCP Bridge. Each needs the plugin window look: one frame, one header, the same controls. Drawn once as a plugin window template, then each plugin uses it.

## F. Out of this plan

Kanvaz Mini, Kanvaz Link and the website have their own plans.

## Suggested order to draw

1. About, Profiles, Plugin discovery, Plugin permissions (one board, `demo/lock-board` tab 11 to 14).
2. Shortcuts, Templates, Boards, First run.
3. Export, Recovery, Crop, Command palette, Search.
4. Presentation, Map and Inspector, media controls, plugin window template.
5. Small dialogs, toasts, empty states.

Each is drawn on the lock board, approved by the owner, then planned and built.
