# Redesign, one screen at a time

*Status: plan, written 2026-12-04. Nothing in `src/` changes until the owner says "go" on a
screen. The work starts after 9.9.0 is in the beta lab and the owner sends screenshots.*

## How it works

The owner sends a screenshot of one current screen with remarks. We then do the same four
steps every time:

1. Compare. I put the screenshot next to the matching screen in the redesign preview and
   write down what differs and what the remark asks for.
2. Prototype in `demo/` only. The change is built in the preview page, never in `src/`.
3. The owner looks at it and says "go", or sends more remarks. Nothing moves without "go".
4. After "go", the change is ported to `src/` as one small commit per screen, checked with a
   real screenshot at the sizes and themes below, and listed in the CHANGELOG.

One screen per round keeps every change small enough to check properly and easy to undo.

## What the preview is

`demo/kanvaz-redesign/index.html` is one page that opens in any browser, offline. It is a
design sketch: nothing is saved and nothing is sent. The README next to it lists what it
shows. Pictures on cards are blank when the file is opened outside the project folder; that
is the browser, not a fault in the page.

## Current app against the preview

| Area | Kanvaz today | Redesign preview |
|---|---|---|
| Top | Title bar with toolbar buttons (New, Open, Import, Save, zoom, undo, redo, Board/Map/Scratch) in one strip | Slim title bar with board name, an update pill and a few icons. Zoom, fit and the mode switch float over the canvas |
| Tools | One icon rail on the left that opens panels (Boards, Properties, Layers, Tasks, Settings) | A left rail of tools (Select, Hand, Note, Picture, Frame). Panels move to a right side panel with five tabs |
| Side panel | Left, one section at a time, opened from the rail | Right, floating and rounded, five tabs across the top, closes with X or Ctrl+B |
| Canvas | Fills the area between the toolbar and the status bar | A rounded floating surface with a soft margin around it. Tab hides every panel |
| Cards | Title bar and footer chrome, handles now bigger | Title bar is one setting for all cards, per card override, corner radius global with per card override |
| Settings | Long scrolling list, now with a Keyboard section | Sections with a search box, panel background picture or GIF with automatic readability, eight themes |
| Numbers | Typed into fields | Drag a number left or right to change it, Shift fine, Ctrl coarse |
| Small details | Plain hover states | Soft light that follows the cursor, sliders show a value bubble, handles scale with zoom |

## Screens, in the order I suggest

Each is one round. The owner can reorder or skip any of them.

1. Title bar and toolbar (the biggest change, everything else hangs off it).
2. Left rail and the right side panel frame.
3. Boards tab.
4. Properties tab, with scrubbable numbers.
5. Layers tab.
6. Tasks tab.
7. Settings, including the Keyboard section built in 9.9.0.
8. Card frame states: idle, hover, selected, editing, per card type.
9. Home Screen and first run.
10. Command Palette, search bar, context menus.
11. Map View.
12. Scratch Board.
13. Dialogs: About, Keyboard shortcuts, errors and toasts.
14. The setup window (already designed, only a polish pass if asked).

## How each screen is checked before "go"

- Dark and light theme, plus any theme the owner names.
- Window sizes 1280 by 720 and the smallest the app allows.
- Idle, hover, selected, empty and full states where they exist.
- Keyboard only: every control reachable, visible focus, and the rebound keys still work.
- Real screenshots, not DOM values. A screenshot of the old screen and the new one go next to
  each other in the round's notes.

## Questions for the owner

These stay open until answered. None blocks the first round.

1. Layout: does the right side panel replace the left one, or should the side be a setting?
   Suggested: right by default, with a setting, because the preview is built around it.
2. Does the tool rail (Select, Hand, Note, Picture, Frame) ship in the first round or wait for
   the toolbar round? Suggested: with the toolbar round, since it changes how cards are added.
3. Themes: the preview has eight, six aimed at animators and VFX artists. Ship all eight, or
   start with the current two plus the ones the owner likes?
4. Panel background picture or GIF: part of this redesign, or a later release? It touches
   readability and file size.
5. Scrubbable numbers: every number field, or only Properties?
6. What must stay exactly as it is today? Anything the owner names is frozen and I will not
   touch it.

## Rules that hold for every round

- Purple, minimal, human made. No glow, no gradients, no confetti.
- No existing control or text is removed while polishing. A control only moves.
- Every user visible word goes through the humanizer rules.
- A change that alters how a board looks needs a settings default that keeps existing boards
  as they are, the way the corner shape setting does.
