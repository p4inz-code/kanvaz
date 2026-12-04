# Draw on the board: an optional combined mode (issue #36)

*Status: plan only, written 2026-12-04. Nothing is built. The owner asked to plan
merging Board and Scratch after the reporter pushed back. Board, Map and Scratch
stay as they are for everyone who does not turn this on.*

## The request, read carefully

Issue 36 comes from gabrielcamilo0321. The first message says: "I don't like to
use a separate mode to draw over my pictures", and asks for a setting that moves
the drawing tools from Scratch to the normal board.

The reporter followed up three times:

- Scratch already has a Select tool (press `V`) that moves and arranges cards, so
  one mode seems to do both jobs.
- They only want a setting for people who dislike the default.
- Other image boards have a single mode.

That is a fair reading of the code, and it changes the answer. An opt-in setting
costs nobody anything, as long as the default stays the same.

## What the code already allows

From `src/scratch-board.js` and `src/canvas.js`:

- Scratch is not a different layout. It uses the same `#canvas-world`, the same
  cards and the same camera as Board. It adds a background canvas, one stroke
  canvas above the cards, and a toolbar.
- Strokes are stored in world coordinates and travel with the board file.
- The Select tool is already "Board behavior with no drawing", so in Scratch you
  can pan, select, drag and marquee cards exactly as in Board.
- The seven drawing tools are pen, highlighter, line, arrow, rectangle, ellipse
  and eraser, on keys `1` to `7`.

So a combined mode is mostly this: Board View hosts the Scratch toolbar and stroke
layer, starts on the Select tool, and the separate Scratch button goes away.

## What it needs that does not exist yet

1. (Already done: strokes have been part of undo and redo since 9.5.2, checked live on 2026-12-05. The old note below is out of date.) Undo for strokes. The file header said strokes are not part of undo, and "Clear
   all strokes" is the only way back. People will draw on their pictures all day,
   so a combined mode without undo would feel broken. This is the real cost.
2. A decision for the number keys. `1` to `9` recall view bookmarks in Board and
   `1` to `7` pick drawing tools in Scratch. In a combined mode both cannot own
   them.
3. A home for the Scratch background (ruled, plain, grid). Board has its own grid.
4. A clean way for `Esc` and `V` to mean "stop drawing, go back to moving cards".

## Proposal

A setting, off by default: Settings, Canvas, "Draw on the board".

When it is on:

- Board View shows the drawing dock, hidden until opened and always starting on
  Select, so the first click on a picture still selects it.
- A drawing tool, once armed, draws. `V` or `Esc` returns to Select. The cursor
  shows which one is active.
- The Scratch button leaves the mode switch. Board and Map remain.
- Strokes belong to the board, as today. A board saved in combined mode opens
  fine in separate mode and the other way round, because nothing about the file
  changes.
- Scratch's background styles move into the dock as an optional "paper" setting
  that is off in combined mode unless the person picks one.

When it is off, nothing changes.

## Questions for the owner

| # | Question | Suggested answer |
|---|---|---|
| 1 | Is this opt-in only, default off? | Yes. Separate modes stay the default |
| 2 | Name of the setting | "Draw on the board" |
| 3 | Number keys in combined mode | Tools use `Shift+1` to `Shift+7`, bookmarks keep `1` to `9`. Both rebindable once the keymap lands |
| 4 | Scratch paper backgrounds | Kept as an option inside the dock |
| 5 | Does Map View get drawing? | No. Map stays a map |
| 6 | Strokes in undo, even for separate mode | Yes. It fixes a known gap for everyone |
| 7 | Reply to the reporter | Say it is planned as an opt-in setting, with undo first |

## Work, in order

1. Stroke undo and redo in `history.js`, for both modes. Sized M. Test: draw,
   undo, redo, clear, save, reload.
2. A `drawOnBoard` setting and its Settings row. Sized S.
3. Host the dock and stroke layer in Board View when the setting is on; hide the
   Scratch button. Sized M.
4. Tool keys through the keymap registry (`src/keymap.js`), so none of this adds a
   hardcoded key. Sized S, after the keymap rewiring.
5. Live test on Windows at 100 and 125 percent: draw, select, pan, zoom, export,
   save and reopen in both modes.

Total: one long session, after undo. It fits 9.9.0 only if the keymap rewiring is
done first. Otherwise it goes in 9.10.0.

## Acceptance

- With the setting off, every behavior and every key is exactly as in 9.8.8.
- With it on, a click on a picture selects it, a drag with a tool armed draws, and
  the dock never covers the revealed toolbar.
- Strokes undo and redo in both modes and survive save and reload.
- Boards open in either mode, with no file change.
- `npm run validate` includes the stroke undo test.

## Not in scope

Merging the modes for everyone, drawing and arranging with one gesture, or drawing
in Map View.
