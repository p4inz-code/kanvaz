---
title: "Board View"
layout: default
description: "How the Kanvaz infinite canvas works: moving, resizing, aligning and annotating cards on a board."
---

# Board view

*Verified against Kanvaz v9.9.16.*

Board View is the main canvas, a free-form 2D space where reference
cards live, get arranged, and get connected. It's the default view
when you open a board; switch back to it any time from the toolbar or
the `M` shortcut (which toggles [Map View](map-view.html)).

![Board View with color, text, and URL cards laid out on a clean grid](assets/board-view.png)

## Card types

Every piece of reference material on a board is a **card**. Kanvaz
recognizes:

| Type | What it holds |
|---|---|
| Image | Any raster image, PNG, JPG, WEBP, TIFF, and more |
| GIF | Animated GIFs, played inline |
| Video | Common video formats, with an inline scrubbable player |
| Audio | Audio files with a waveform preview |
| 3D Model | glTF/GLB, OBJ, FBX, and more, see [Media Previews](media-previews.html) |
| Note | A freeform sticky-note style text card |
| Text | A single styled text label |
| Color | A named/hex color swatch, click it to open Kanvaz's own color picker |
| URL | A link-out reference card |
| File | A reference to a file Kanvaz can't preview inline (still tracked, still linkable) |

## Notes and text

To place floating text, click Text in the island tray (or press `X`) and click the board. Drag instead of clicking to set the width. Select words and the bar has a text colour, with a Custom cell for any colour.

Notes are rich text all the time. Double-click a word, or select any text, and a small bar shows up with bold, italic, underline, colour, highlight, lists and indent. There is no Markdown to learn and no preview mode. Paste text onto the board and it becomes a note. Paste a web address and it becomes a link card. The search box finds words inside notes too.

## Several boards in one file

One file can hold more than one board. The Boards panel lists them for a quick switch. The **All** button next to **Template** opens the Boards page: every board with a small picture of its real layout, its card count, and a mark on the one you have open. Search by name, sort in order or by name, **Rename** a board in place, **Delete** one (Kanvaz asks first), or start a **New board**, **Open file** or go to **Templates**. Click a row to switch to that board. Escape closes the page.

## Cropping a picture

Right-click an image or GIF card and choose **Crop…**. The whole picture
opens with a crop box on top. Drag a corner or an edge to resize the box,
drag inside it to move it, or drag outside it to draw a new one. Press
`Enter` to apply or `Esc` to cancel. **Reset crop** in the dialog puts the
box back to the whole picture.

A crop never changes your file. Kanvaz remembers the box as four fractions
of the picture, so you can open Crop again later and pull an edge back out.
The card follows the crop, so the cropped picture fills the frame. Export
is the one place the crop is applied for real: an exported PNG, JPEG, WEBP
or BMP contains only the cropped part.

You can also run **Crop Selected Picture** from the Command Palette
(`Ctrl+K`). Video cards cannot be cropped yet.

## Rotating a card

Move the pointer just outside a corner of a selected card and the cursor
turns into a rotate cursor. Drag to turn the card around its centre. The
angle is also a number box in Properties, where you can drag it too.

## Getting cards onto the board

See [Import & Export](import-export.html) for every path in detail
drag-and-drop, paste, the Import menu, and PureRef migration all land
here as cards.

## Selecting and arranging

- Click a card to select it; Ctrl+click or drag a box
  (Ctrl+drag) to select several
- Drag to move; arrow keys nudge 1px, Shift+arrow nudges 10px
- Ctrl+D duplicates the selection, and Ctrl+C (or Ctrl+X to cut) then Ctrl+V copies it (also onto another board); Delete removes it
- Ctrl+G groups 2+ selected cards, Ctrl+Shift+G ungroups
- In Properties, under Layer, Keep can hold a card Always in front of or Always behind the other cards. Bring to Front and Send to Back then only reorder cards inside the same group
- Right-click a selection for Align and Distribute. The same
  operations exposed to the [MCP Bridge](mcp-bridge.html) as
  `alignCards`/`distributeCards`/`tidyUp`

## Per-card panels

<figure class="shot"><img src="assets/annotate.png" alt="The Properties panel with the Annotate toolbar open on an image card" loading="lazy"><figcaption>Annotate any card: brush width and color are in Properties.</figcaption></figure>

With a card selected:

- `E`: [Properties](side-panel.html#properties) (transform, opacity, tags, custom key/value properties)
- `C`: Connections (wire it to another card. This is what [Map View](map-view.html) visualizes)
- `A`: Annotate (draw directly on an image/video/GIF/3D card)
- `P`: Pin / unpin
- `H`: hide/show its annotations

## Isolate view

`Shift+I` hides every card except the current selection, useful for
focusing on one cluster of a busy board without deleting or moving
anything. Press it again (or `Escape`) to bring everything back.

The **lock** button right next to Minimize in the titlebar (or `Ctrl+Shift+L`) turns on MoodLock from anywhere, and while Isolate View is on a second small lock also appears in the top-right corner. MoodLock: every toolbar, the titlebar, the side panel and the status bar disappear, Kanvaz stays on top of your other windows, and the board becomes read-only, so what is left is just the reference sitting next to the app you are working in. Camera keys (`F`, `0`, `+`, `-`) and the mouse wheel still work, and Left / Right flip through the board's cards one at a time in reading order (the corner shows "3 / 12"). Kanvaz also remembers where you parked the locked window and puts it back there next time (only if that spot is still on a connected monitor), then restores your normal window when you unlock. In the locked state the corner control also has a drag grip so you can still move the window. Click the lock, press `Ctrl+Shift+L`, or press `Escape` to bring everything back exactly as it was. With nothing isolated, `Ctrl+Shift+L` on a selection isolates it first, and on an empty selection it locks the whole board.

## Zoom and navigation

| Action | Shortcut |
|---|---|
| Zoom in/out | Mouse wheel, a pinch on a trackpad, or `+`/`-` |
| Pan on a trackpad | Two-finger scroll (Settings, Scroll gesture can switch this back to always zoom) |
| Fine zoom | Ctrl+Scroll |
| Pan | Middle-mouse drag, Space+drag, or Alt+drag (works over cards too) |
| Reset zoom | `0` |
| Fit all cards | `F` |
| Zoom to selection | `Shift+F` |
| Save/recall a view | `Ctrl+1..9` to save, `1..9` to jump back |

The full reference, including every card and file shortcut, is in
[Keyboard Shortcuts](shortcuts.html).

## Related

- [Map View](map-view.html): see the same cards as a connection graph
- [Side Panel](side-panel.html): Properties, Layers, Tasks, Settings
- [Templates](templates.html): start from a curated card layout instead of blank
