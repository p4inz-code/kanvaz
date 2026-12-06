# Making Kanvaz feel like an industry-standard tool

*2026-12-06. A checklist for every screen in 9.9.1 and after. Based on the habits people already know from Figma, Notion, Linear, Blender and system settings. Plan only.*

## Less clutter: the rules

1. One main action per screen, one colour for it, placed top right or bottom right.
2. Details appear when asked for: a side drawer, a menu, a fold. Not all at once.
3. No more than five controls in a row. Extra ones go behind a three-dots menu.
4. Three text sizes per screen: 12, 14 and 20.
5. One spacing grid: 4, 8, 12, 16, 24, 32. Space groups things, lines do not.
6. One border weight, one corner rule, one shadow style.
7. Secondary information (counts, dates, paths) is small and grey, and never the first thing read.
8. An empty state says what this is and has one button.
9. Rare actions (import, refresh, reset) live in a menu, not on the toolbar.
10. Every row can be used with the keyboard, and its actions show on hover and on focus.

## Industry-standard behaviours

| Area | Standard to follow | Kanvaz today |
|---|---|---|
| Search everywhere | Ctrl+K opens the command palette from any screen | Exists, needs the new look |
| Settings | Opens with Ctrl+comma, left categories, search, changes apply at once | Plan: Settings window |
| Undo and redo | Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y both work | Ctrl+Y only, add Ctrl+Shift+Z as an alias |
| Selection | Click selects, Shift extends, Ctrl toggles, drag boxes, Esc clears | Exists |
| Handles | Corner marks to resize, an edge strip, a rotate handle above | Plan: Figma-style handles |
| Context menu | Right-click gives the actions for the thing under the mouse, Shift opens the plain list | Plan: radial and list |
| Rename | Double-click or F2, Enter saves, Esc cancels | Frames break this today |
| Delete | Delete key, with undo, no "are you sure" for things you can undo | Exists, setting for confirm |
| Dialogs | Focus moves in, Esc closes, the main button is the default, focus returns | Plan: one dialog helper |
| Feedback | Every action shows a result: a toast, a status line, a saved mark | Partly |
| Loading | Skeleton or progress with a real number, never a bare spinner | Update bar done |
| Errors | Say what happened and what to do, never a code alone | Plan: audit copy |
| Files | Drag in, drag out, recent files, autosave, recovery | Exists |
| Windows | Standard window buttons, a visible title, resizable panels | Exists |
| Accessibility | Names, focus ring, contrast, reduce motion | Plan: block 1 and 2 |
| Speed | Opens fast, scrolls and zooms at the display rate, big boards stay smooth | Baseline measured in the audit |

## Terms, so everything reads the same

Use these words everywhere and no others: Board, Card, Frame, Profile, Plugin, Template, Settings (not Preferences), Shortcuts (not Hotkeys), Turn on and Turn off (not Enable and Disable), Remove (for plugins), Delete (for boards and cards), Change (for a key), Reset.

## The three drawings of the seven screens

| Version | What it is | Controls on screen, counted in the browser (About, Profiles, Plugins, Permissions, Shortcuts) |
|---|---|---|
| 1 `demo/screens-high` | First pass, plain | 8, 20, 15, 3, 30 |
| 2 `demo/screens-dcc` | SaaS and DCC mix, dense and powerful | 9, 13, 18, 4, 57 |
| 3 `demo/screens-clean` | Clean and standard, one main action each | 6, 7, 10, 2, 17 |

Version 3 has the fewest controls on Profiles, Plugins and Shortcuts. About and Permissions are small in all three, so the gain there is in what is shown, not in the count. Version 3 is the proposed default. Version 2 stays as the "power" reference: its inspectors, trust scale and search by key can return as optional panels when a person asks for more.

## How it is checked

Each screen is measured for text size, contrast, field borders and control count, then read by a person who has not seen it. A screen that needs a legend to understand is not finished.
