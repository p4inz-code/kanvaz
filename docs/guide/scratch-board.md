---
title: "Drawing on the board"
layout: default
description: "Draw on your Kanvaz board with the pen, highlighter, line, arrow, rectangle, ellipse and eraser, from the tool tray in the toolbar."
---

# Drawing on the board

*Written for Kanvaz 9.9.0.*

You can draw straight onto the board, over your cards, without making a card for it. Circle something, point an arrow at it, or rough out an idea next to your references. The drawing belongs to the board and is saved in the file.

There is no separate mode for it. Drawing is a set of tools in the floating toolbar at the top of the canvas.

## Open the tools

Click the **>** at the right end of the toolbar, or press `T`. The tray slides out. Click it again to put it away.

## The tools

| Tool | What it does |
|---|---|
| Select | Back to normal: click, move and select cards. `V` or `Esc` gets you here |
| Hand | Drag to pan the board, even if you start on a card. `Shift+H` |
| New note | Adds a note card in the middle of the view |
| Frame | A labelled dashed box behind your cards. Drag it and the cards fully inside it move with it |
| Add a picture | Opens the import dialog |
| Pen | Freehand drawing |
| Highlighter | A wider, see-through stroke |
| Line | A straight line. Hold Shift to snap to 0, 45 or 90 degrees |
| Arrow | A line with an arrowhead. The style bar lets you choose the head (open, filled, dot or none), a separate shape for the start of the arrow (none, open, filled or dot), the head size, and an outline with its own colour and width |
| Rectangle | A rectangle outline. Hold Shift for a square |
| Ellipse | An ellipse outline. Hold Shift for a circle |
| Eraser | Removes a whole stroke when you drag over it |

Next to the tools are the stroke colour and Clean board, which removes every stroke on the board (you can undo it). Width and opacity are in Properties while a draw tool is armed.

## Keys

`D` arms the pen, and pressing it again goes back to Select. While a draw tool is armed, `1` to `7` pick Pen, Highlighter, Line, Arrow, Rectangle, Ellipse and Eraser, and `8` picks a shape: press it again to go from Triangle to Diamond to Star. When no draw tool is armed, `1` to `9` recall your saved views as usual. Every one of these keys can be changed in Settings, Keyboard shortcuts.

## Undo, Map View and old boards

Strokes undo and redo with everything else, one step per stroke. Map View has nothing to draw on, so the tray is hidden there and your strokes are back when you return to Board. A board saved with the old Scratch Board opens with its strokes in place. The old Scratch background (ruled lines, plain colour, grid) is not used any more, because you draw on the board's own grid.

## Related

- [Board View](board-view.html): the cards you draw over
- [Keyboard Shortcuts](shortcuts.html): the tool keys
- [Settings](settings.html): rebind any key

## Fill, drawings behind cards, and pen pressure

- New closed shapes are filled by default. Untick Fill in the style bar for an outline. The fill colour and opacity show as soon as Fill is ticked.
- Tick Behind cards in the style bar to draw something under your pictures and notes. A drawing behind the cards can not be picked through a card.
- With a pressure pen, a pen stroke gets thicker where you press harder and thinner where you press lighter, inside the same stroke. Mouse and touch strokes keep one width. Pen pressure can be switched off in Settings, Pen and touch.
- The tool tray starts open and remembers whether you closed it.
- Line thickness can go up to 200 and an arrow head up to 300. An arrow outline is drawn first, in its own colour, wider on every side.
- A pen records every point it reports, so fast strokes stay smooth.
- Ctrl and left-drag zoom (when Left-drag zooms is on in Settings) works while a draw tool is armed, the same as the pan key.

## Editing an arrow

Select an arrow and you get three handles. The hollow squares at the start and the end move the ends; hold Shift to keep steps of 15 degrees. The filled square in the middle bends the arrow; hold Shift to make it straight again.
