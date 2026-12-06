# Implementation spec for the final screens (9.9.1)

Status: ready to build when the owner says "go". Nothing here is built yet.

Drawings: `demo/final-screens/index.html` (13 screens, one kit), `demo/radial-menu/final.html` (four radial menus), `demo/design-system/index.html` (elements, error messages). Master plan: `FINAL_SCREENS_MASTER_PLAN.md`.

## Why this pass

The first drawings used the common look: filled purple wedges, evenly rounded chips, boxes inside boxes. This pass removes all of that. What is left is small on purpose.

## The look, in six rules

1. Hairlines instead of boxes. A row is a line under text, not a card.
2. A ruler along the top of every window (a tick every 8 px, a long tick every 48 px). It is the one repeated mark.
3. Numbers and readouts in the mono face: version, size, angle, position, counts.
4. Crop marks only on the thing that is selected or in focus. Never as decoration.
5. One accent colour, used once per screen: the main button, or the selected row, not both.
6. One sharp corner on windows and cards (top-left). Buttons and fields are evenly rounded so they read as controls.

## Tokens to add to `src/main.css`

`--plate #121217`, `--line #2c2c37`, `--line2 #4a4a5c`, `--field #6c6c88`, `--ink #e2e2ee`, `--ink2 #b4b4cc`, `--ink3 #9a9ab8`, `--acc #9d7fff`, `--ok #5ed3a0`, `--warn #f0b94a`, `--info #6aa9ff`. Text sizes 12, 14, 15 (titles), 20, 28 (About name only). Spacing 4, 8, 12, 16, 24, 32. Every pair is checked for contrast in `npm run validate`.

## Parts to add to `src/parts.js` and `src/parts.css`

`window` (header, ruler, body, footer), `row`, `section header` (mono label and hairline), `segmented`, `switch`, `field`, `key cap`, `radio` (diamond), `tick scale` (progress, size, release tape), `crop marks`, `thumb`. Each part has the states rest, hover, focus, disabled. The existing auto-upgrade of `select` and number inputs stays.

## Screen to code map

| Screen | Today | Build |
|---|---|---|
| About | `showAbout` in `src/ui.js` | Two columns: logo, name, tagline, version, update line with a whole-tick progress and one button on the left. A title-block table (build, made by) on the right. A release tape (one tick per minor version, labelled at each major, hover shows the note) and a footer with links and Copy version info. The release notes come from `CHANGELOG.md`, read at build time into a small JSON file. |
| Profiles | `showManageProfilesDialog` in `src/boards.js`, `src/sidepanel.js` | Rows with initial, name, boards count, In use tag or Switch, a menu. One main button: New profile. |
| Plugins | `showOfficialPluginsBrowser` in `src/ui.js` | Search, three segments (Official, Installed, Community), rows with a switch. The permission list is its own window. |
| Plugin permission | message box | A window with an It can list and an It cannot list. Allow is the main button. |
| Templates | Home, Templates | Search, segments, a three column grid of thumbnails. |
| Boards | Home, Boards | Search, sort segment, rows with a thumbnail, name, count, time. |
| Shortcuts | `showShortcuts` (many callers) | One searchable list in groups, key caps, Change on each row, a capture state with crop marks and the conflict message. No new hardcoded key in `src/shortcuts.js`. |
| Command palette | `src/commands.js` | Input, Recent and Commands groups, icon, name, key hint, accent tick on the selected row. |
| Export | `showExportPicker` in `src/app-ui.js` | Preview left. Format, what, scale (tick slider) and the result size right. |
| First run | `showFirstRunIfNeeded` in `src/ui.js` | One window: Look, Start with, Keys. Writes the settings once. |
| Recovery | `showRecoveryDialog` in `src/app.js`, `showSaveConflictDialog` in `src/boards.js` | Rows with a thumbnail and what was restored. Keep and save is the main button. |
| Crop | `src/crop-dialog.js` | Preview with crop marks, shape segment, width, height and position readouts, thirds grid switch. |
| Messages | `src/errors.js` | See below. |

## Errors (calm)

One error object: code, level, title, one line, a safe line, actions, details. Amber icon for things that need the person, blue for a restart, no red. Title in normal text colour. The safe line ("Nothing was lost.", "Your boards are safe.") shows when it is true. The code sits in Details. All 16 messages are in the Error messages page of `demo/design-system/index.html`. Add a validate test: every code has a title and a fix, no em dash, no arrow, no menu name that does not exist, no capitals shouting.

## Radial menus

Four designs (pie, two rings, tick dial, card centre), icons on the wheel, name and angle readout in the hub, three wheels each opened by the right button, middle button or a held key, slots changed by drag and drop, per card type. See `RADIAL_MENU_AUDIT.md`. Open for the build: 150 ms hold, touch and pen, lock and read-only.

## Build order (one go)

1. Tokens and parts. 2. Error object and messages. 3. Window helper with focus trap, Esc and focus return. 4. About, Profiles, Plugins, Permission. 5. Templates, Boards, Shortcuts, Palette. 6. Export, First run, Recovery, Crop. 7. Radial menus. 8. Anything left in `SCREENS_REMAINING.md` (Presentation, Map view, Inspector, annotation bar, media controls, small dialogs, toasts, plugin window).

## Proof for each screen

Opens by keyboard and by mouse, Tab reaches every control and shows a ring, Esc closes and focus returns, no text under 12 px, contrast passes in both themes, nothing is cut off at 1280 by 720, and the screen is checked with a real screenshot in the running app, not only in the preview.
