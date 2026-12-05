# Replacing every operating system part with our own

*2026-12-05. Rule 1 of `P4INZ_RULES.md`: nothing made by the operating system. This page counts what
Kanvaz uses today and splits the work in two lists, as the owner asked. Plan only.*

## What Kanvaz uses today (counted in the code)

| Windows-made part | Count | Where it shows |
|---|---|---|
| Drop-down lists (`select`) | 15 | Settings, Properties, dialogs |
| Colour pickers (`input type=color`) | 8 | Properties, Scratch colour, Theme Creator |
| Hover hints (`title` text) | about 107 | buttons and icons across the app |
| Number, slider and check boxes | about 17 | Settings, Properties |
| Message and error boxes (`showMessageBox`, `showErrorBox`) | 3 | the main process |
| File Open and Import windows (`showOpenDialog`) | 10 | Open, Import, templates, plugins |
| File Save windows (`showSaveDialog`) | 5 | Save, Save as, exports |

Already ours: the window frame and its buttons, the right-click menu, the Command Palette, most
dialogs, the Doctor, the update card, the Help menu, and a tooltip system (`tooltip.js`) that reads
`data-tooltip`. There is also a colour picker (`colorpicker.js`) that is not used everywhere yet.

## List A: for 9.9.0 (urgent: every fix, and every approved design must match)

1. **Hover hints.** One shim turns every `title` into our tooltip and removes the native one, so the
   107 are fixed at once. New code uses `data-tooltip` only.
2. **Message and error boxes.** The three Windows boxes become our own dialog. The error box is the one a
   person sees when something crashes, so it must be ours and readable.
3. **Colour pickers.** All 8 use our own picker with a tick-scale hue strip and hex field.
4. **Drop-down lists.** One custom drop-down (keyboard, search for long lists, our motion) replaces the
   15 `select` elements.
5. **Check boxes.** One custom switch and check box replaces the native ones.
6. **The two already-approved screens** (Home and the update card) are built from their previews with no
   native parts.

A check is added to `npm run validate` that fails when new code creates a `select`, a colour input, sets
`title` for a hint, or calls `alert`, `confirm` or `prompt`. The remaining items on List B are allowed
only through a short list in the test, so the list shrinks until it is empty.

## List B: for 9.9.1 (follows once the 9.9.0 final beta has passed)

1. **Our own file window**, same features as the Windows one and more, in our palette and motion:
   - folders, back, forward and up, a path bar you can type in, drives and places (Desktop, Documents,
     Pictures, Downloads, recent);
   - list, detail and grid views, sort by name, date, size or type, filter by file type, search;
   - thumbnails and a preview of the selected file, which Windows does not give;
   - multi-select, select all, keyboard control, drag a file in;
   - new folder, rename, and for Save a name field with a file type list and an overwrite question;
   - works for Open, Import, Save, Save as and every export.
   Until it ships it is the one approved exception.
2. **Number and slider boxes.** One custom stepper (drag the label to scrub, type to set) and one slider
   with a tick scale replace the 17.
3. **Scroll bars** are drawn by us everywhere.
4. **Anything else the check finds** after List A, listed and fixed in order of use.

## The main process

The Windows file windows and boxes are opened by the main process. The custom file window and dialogs
live in the renderer, so the main process only provides what the renderer cannot do itself (listing a
folder, reading file details, writing a file). Those calls stay behind the existing path checks.

## Questions still open

1. Should the file window be one component with three modes (Open, Import, Save), or separate? Suggested:
   one, three modes.
2. Should it remember the last folder per action (Open, Import, Save)? Suggested: yes.
3. Does it show hidden and system files? Suggested: hidden by default, one switch to show.
EOF
echo done