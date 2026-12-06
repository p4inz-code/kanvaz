# Final screens master plan (9.9.1)

Status: plan only. Nothing here is built until the owner says "go". Nothing is official until he says "official".

Preview: `demo/design-system/index.html` (tokens, elements with every state, the error system, all 16 messages, the plan).

## Q&A

**What is wrong with the interface today?** The boxes (windows) look better than the parts inside them. Buttons, fields, menus, chips and hints were drawn one at a time, so they differ from screen to screen. Errors are worse: the text uses arrows, em dashes and menu names that do not exist ("Settings, Developer"), and the same error looks different in each place.

**What is the fix?** One set of elements, each with the same states everywhere, and one way to show an error. Screens are then built from those parts, so a screen cannot drift.

**What is in the element set?** Buttons (primary, secondary, ghost, danger, small, icon), fields (text, search, number by drag, key capture), drop-down, segmented, switch, check box, choice, tick slider, chips, hint, key cap, menu, tabs, list row, card, avatar, progress line, skeleton, empty state, toast. States: rest, hover, focus, disabled, error, loading. Reference: Figma and Blender for density, Linear and Raycast for calm.

**What are the rules for the elements?** Text 12 px minimum, three sizes (12, 14, 20). Text 4.5:1 or better, field borders 3:1. State is a word or an icon as well as a colour. One main button per screen. Every icon-only button has a name. Motion is 120 to 200 ms, no bounce, no loops, off with reduce motion.

**How do errors stay friendly?** No red, no capitals, no code in the title. An amber bar for things that need the person, a blue bar for a restart, a green line saying the work is safe. The words start with what is true ("Your boards are safe"), then the fix, in plain speech ("didn't", "can't", "this time"). One message at a time, queued. The preview shows before and after.

**How do errors work?** One error object: code, level, title, one-line fix, actions, details. Five levels: info, success, warning, error, fatal. One renderer draws it as an inline note, toast, banner, card overlay, dialog, recovery dialog or full screen. The title says what happened. The line says whether the work is safe and what to do. The code lives in Details with Copy details. Nothing is sent anywhere unless the person presses Report.

**What does each error say?** See the table on the Error messages page of the preview. Two new codes are proposed: E200 plugin stopped, E301 update did not finish.

**Which places can an error appear?** Next to a field, toast, banner, on a card, dialog, recovery after a crash, full screen, plugin, update, and the Doctor log (last 25, memory only).

**What stays private?** User names in file paths are removed from Copy details. The log is never written to disk.

## One-go order

1. Tokens and elements into `src/parts.js` and `src/parts.css`. A living style guide page lists them.
2. Error system in `src/errors.js`: new copy, levels, actions, details, one renderer. Tests in `npm run validate` for every code (title present, fix present, no em dash, no arrow, an action present, no menu name that does not exist).
3. One dialog helper with a focus trap, Esc and focus return. Old dialogs move onto it.
4. Settings, Shortcuts, About, Profiles, Plugins, Templates, Boards (version 3 drawings).
5. The rest: First run, Export, Recovery and save conflict, Crop dialog, Command palette, Search, Presentation, Map view and Inspector, Annotation toolbar, card media controls, small dialogs, toasts, tooltips, empty states, plugin window template.
6. Installer in light and dark, with its own error screens (not enough space, file in use, unknown publisher).
7. Audit: measured contrast and sizes on both themes, every error triggered on purpose, the skills run again.

## Proof

- Every code is triggered in the real app and the text is read.
- Delete a picture file and open the board: E003 on the card, Locate file works.
- Full disk while saving: toast, then banner, no work lost.
- Damage a board file by hand: E014 offers the backup.
- Kill the app while editing: the recovery dialog says what came back.
- Tab through every element: visible ring and a name on each.
- No text under 12 px, text 4.5:1, field borders 3:1, both themes.

## Radial menu

The four are chosen: Blender pie, two rings, tick dial, card centre. Icons on the wheel, names in the middle. Slots by drag and drop, per card type, three wheels, each opened by the right button, middle button or a held key. See `RADIAL_MENU_AUDIT.md` and `demo/radial-menu/final.html`.

## Open owner decisions

- Pick one of the three screen versions as the default (version 3, clean, is proposed).
- Which of the four radial designs is the default (the other three stay as options).
- Keep any version 2 power panels, or drop them.
- Update channel Beta in the public app, text size scope, per-card-type defaults.
