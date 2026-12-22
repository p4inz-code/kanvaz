# 9.9.16 plan: pages for templates and boards, then the screens that are still not redrawn

Written 2026-12-20, for version 9.9.16. The owner asked for templates and board selection to get a page of their own, the way Plugins has one, and for the screens that were never redrawn to follow. The designs are the approved ones in `demo/final-screens` (Templates, Boards, Shortcuts, First run, Recovery, Search results, Plugin permission). The owner said to plan it and ship it, so the build starts from those designs.

## The decisions

| Question | Answer | Reference |
|---|---|---|
| Where do templates live? | In a window of their own, opened from Home ("All templates"), the Boards panel (Template button) and the Boards page. The old list inside the side panel is gone. | The Plugins and Settings windows, `demo/final-screens` screen 06 |
| What does a template look like in the list? | A picture drawn from the template's own cards (one rectangle per card at its own place, frames as outlines), its name, its real card count. | Rule 5: no sample data. The picture is read from the template file. |
| What can you do there? | Search, All / Yours / Starter, pick one to read who it is for, how long it takes and what it gives you, Use, Delete (your own only), Save this board as a template. | `assets/templates/manifest.json` fields: audience, level, time, gets |
| Where do boards live? | A Boards page: every board in the file with its picture, card count, rename in place, delete (asks first), New board, Open file, Templates. | `demo/final-screens` screen 07 |
| Is "last opened" shown? | No. Kanvaz does not record when a board inside a file was last opened, and the page does not invent it. Sort is "In order" and "By name". | Rule 5 |
| Does the side panel list stay? | Yes, as the quick switch. A new All button opens the page. | The panel is faster for a two-board file |

## Build order

1. Templates page: `src/templates-window.js`, styles at the end of `src/main.css`, entry points in `src/boards.js`.
2. Boards page: `src/boards-window.js`, `KanvazBoards.listBoardsForPage`.
3. Live tests on a fresh profile: `templates-page-live-test.js`, `boards-page-live-test.js`. They check the data against the real template list, search, filters, save and delete, rename, switching, the delete question, Escape, contrast in four themes, and that the page fits the window. A real screenshot of each is read before release.
4. Every older live suite runs again on a fresh profile.
5. CHANGELOG, guide page, README, then the gated release.

## Not in 9.9.16, and why

These screens are still drawn the old way. They keep the readable floor and the ruler. Each is its own piece of work with its own test, and none of them is half done in this release.

- Shortcuts and the Keys group of Settings (needs the key capture from issue 66, so it is built with that and the spine island).
- Settings: the Advanced group.
- First run, Search results and Plugin permission.

Update 2026-12-22: Recovery is built and ships in 9.9.17 (`src/recovery-window.js`, `recovery-page-live-test.js`).

Open question for the owner: which of these goes first in 9.9.17? The recommendation is Recovery, because it is the one people meet after a crash.

## Not included

- Template thumbnails as screenshots. The pictures are drawn from card positions, so they are always true and cost nothing to ship.
- Importing or sharing templates between machines.
