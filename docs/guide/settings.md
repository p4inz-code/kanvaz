---
title: "Settings"
layout: default
description: "Every Kanvaz setting explained: appearance, behavior, window and storage options."
---

# Settings

## The Settings window (9.9.2)

![The Settings window with the Appearance group open](assets/settings-window.png)

Click the gear in the side rail, or press `S`. Settings opens as a window over the board, so you see each change as you make it. There is no Apply button.

- The groups are on the left: Appearance, Canvas and input, Pen and touch, Right-click menu, Cards and tools, Window and install, Files and startup, Keys, Plugins and Blender, and Advanced and reset.
- The search box at the top looks through every setting. The match is highlighted.
- A row that differs from the default shows `changed` and a small reset arrow. Reset all at the foot puts every changed row back.
- **Window, Title bar** can be Show, Auto-hide or Remove. Remove hides the title bar and puts its buttons at the foot of the side rail, with a thin strip along the top for dragging the window. It is not offered on macOS, where the window buttons live in that bar.

More groups in the window:

- **Appearance** has your accent colour, density (Compact, Comfortable, Large for touch and pen), text size from 80 to 200 percent, interface, card text and number fonts, your own font files, and a picture, GIF or video behind the panels with dim, blur, tint and a readability check.
- **Pen and touch** has Pen tablet mode, which turns on Large density, two-finger move and pinch, a two-finger tap to undo (three to redo), press and hold for the right-click menu, pen pressure for thickness, the pen side button and the eraser end.
- **Right-click menu** chooses the wheel or the plain list, one of four wheel designs, its size, which button opens which wheel, and every slot, by drag and drop, for each kind of card. The wheel can be 60 to 180 percent, and the plain list has its own size slider, 80 to 180 percent.
- **Plugins** has search that understands what a plugin does, filters (On, Off, Needs review, Official, Yours, Problems) and sort.
- **Window and install** shows this install and has Repair, open the install folder, open settings and logs, reinstall and uninstall.

- **High contrast** is in Appearance. It gives the whole app stronger text, bold borders and thick focus rings, over any theme and accent.
- **Task corner** shows your open tasks in a corner of the board. You pick the corner, the size, which tasks and how many.
- **Animations** off stops every animation in the app, including the small ones on buttons and panels.
- **Links** show a small box before Kanvaz opens a web address. It has a Don't ask again box.
- **Pen tablet mode** is suggested the first time Kanvaz sees a pen. Say yes and the Pen and touch group is set up for you.
- Every number box can be changed by dragging it. Shift moves in tens, Alt in tenths, and a click lets you type.

Text in the interface cannot be selected or dragged by accident. Fields where you type, logs and error messages can.

The sections below describe the options themselves, and are still right.

*Written for Kanvaz 9.9.0.*

Open Settings from the left rail's gear icon, the `S` shortcut, or
Command Palette → "Open Settings". Settings are per-[profile](profiles.html), so each person sharing an install keeps their own.

![The Settings panel: Appearance and General sections](assets/settings.png)

## Appearance

| Option | What it does |
|---|---|
| Theme | Dark (default), Light, or any theme a [plugin](plugins.html) registers |
| Show minimap | The small navigator in the canvas corner |
| Grid lines | The dot or line grid under your cards |
| Grid style | Reference (default), 3D (origin axes), or Game Dev (tile grid) |
| Card shadows | Drop shadows under cards |
| Hide title and border on image cards | Shows a picture with nothing around it |
| Corner shape | Soft (the default for new installs), Round or Square. An existing install keeps Round until you change it |
| Image card border | Hairline (the default), None or Accent |
| Animations | UI motion. Turn it off for a snappier, static feel |
| Default preview quality | Render quality for 3D models, PDFs and Adobe files (see below) |

## Canvas and input

| Option | What it does |
|---|---|
| Left-drag empty canvas to pan | Pan without needing Space or the middle mouse button |
| Left-drag zooms | For tablets and pens with no scroll wheel. It works over pictures and other cards too. A Ctrl+click that does not move still picks the card |
| Pan gesture | What you hold and click to pan (Alt and left by default). See Mouse gestures below |
| Zoom gesture | The gesture for the zoom drag above (Ctrl and left by default) |
| Box-select gesture | The gesture for dragging a selection box on empty canvas (Ctrl and left by default) |
| Auto-hide toolbar | Hover the top edge to reveal it, otherwise it stays hidden |
| Scroll gesture | "Trackpad pans, wheel zooms" (the default) or "Always zoom". With the default, a two-finger scroll on a trackpad pans, a pinch zooms, and a mouse wheel zooms |
| Drag-zoom speed | How fast Ctrl+middle-drag (or Ctrl+left-drag) zooms: Normal, Fast, Faster or Fastest |
| Double-click canvas creates note | A quick way to drop a note card |
| Snap to grid | Cards snap to the grid when you move or resize them |
| Snap increment | Minor (24 px) or Major (120 px) |
| Always on top | Whether the window floats above others by default (see the Top Mode note in [Keyboard Shortcuts](shortcuts.html)) |

## Files and startup

| Option | What it does |
|---|---|
| Show Home window on startup | Land on the Home window instead of going straight into your last board |
| Confirm before delete | An extra "are you sure" before deleting cards |
| Autosave interval | Seconds between autosaves (10 to 300) |
| Default card width | The width new cards are created at |
| Smart Search | On-device NLP search, off by default. See [Command Palette and Smart Search](search-and-commands.html) |

## Keyboard shortcuts

Every action has a key, and you can change any of them. Open the group you want, click the key, then press the new combination. If another action already uses it, Kanvaz tells you which one and does not change anything. Reset puts a single key back, and "Reset all keys to defaults" puts them all back. Text editing keys such as Ctrl+C and Ctrl+V, and mouse gestures, are fixed by the system, and Escape cannot be assigned. The `?` screen and the Command Palette always show your keys.

## Preview quality

It is the last row of Appearance. It sets the
default render quality for 3D models, PDFs, and Adobe file previews
(Low/Medium/High), see [Media Previews](media-previews.html). High quality
is flagged with a warning since it costs more to render.

## Advanced

Tucked under an "Advanced" disclosure, split into three groups so
unrelated tools don't get mixed together:

- Diagnostics: an FPS/render-time overlay, show card/connection
  IDs, run Map View diagnostics, generate 50 test cards, or export
  debug info to the clipboard
- Plugin Dev: Load an unpacked plugin folder for development
  (see [Plugins](plugins.html))
- Reset: Reset Kanvaz's settings and cache (does not touch your
  board files)

## Related

- [Profiles](profiles.html): Settings are scoped per profile
- [Plugins](plugins.html): plugin-contributed settings panels appear
  in their own section below the built-in ones

## Mouse gestures

Under Canvas and input, **Pan gesture**, **Zoom gesture** and **Box-select gesture** are set by pressing what you want. Click the box, then press a key, or hold Ctrl, Alt, Shift or a key and click with any mouse button. A plain left click alone is not accepted, because it would take over every click on the board. Escape cancels and **Off** turns the gesture off. If another gesture already uses it, Kanvaz asks whether to replace it, keep both or cancel. A key that is also a keyboard shortcut still runs its shortcut.
