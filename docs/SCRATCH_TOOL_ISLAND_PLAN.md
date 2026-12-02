# Scratch mode: bubble island and hover flyouts — plan only

*No implementation. Companion to `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`
(A3). Reference behaviour: Adobe/Photoshop tool groups (hover or hold a group to
reveal the rest of that category) and the floating contextual bars in current
Adobe apps.*

---

## 1. Why the current toolbar cannot grow

`src/index.html:175-235` renders the Scratch bar inside the main top toolbar:
select, separator, pen, highlighter, line, arrow, rectangle, ellipse, eraser,
separator, colour swatch, separator, clear. The file's own comment records the
consequence: width and opacity inputs were removed because the bar "got wide
enough to force the WHOLE app toolbar into horizontal overflow".

So the bar is not merely small — it is **full**, and it is competing with the
main toolbar for the same row. Adding a shape, a text tool or a fill bucket
anywhere means taking something else away. The redesign is the prerequisite for
every future drawing tool, not a cosmetic preference.

## 2. Target structure

Two pieces, one of which is visible at a time.

### 2.1 Bubble island (default, always visible while Scratch is active)
A floating rounded capsule, horizontally centred near the bottom of the canvas,
holding **five** controls:

```
┌───────────────────────────────────┐
│  ✥   ✎   ▭   ⌫   ●            │
└───────────────────────────────────┘
  select pen shapes eraser colour
```

- Drag handle on the left (`✥`); the position persists per profile.
- Never overlaps the status bar (clamped 12 px above it).
- Collapses to a single 36 px puck when a drawing tool is armed and the pointer
  is not near it, so it does not sit under the cursor while drawing.
- Clicking a grouped button (shapes, eraser) armed the **last used** member of
  that group; the small triangle in the corner marks it as a group.

### 2.2 Edge rail (the "see all tools" surface)
A slim vertical rail docked to the left edge of the canvas, revealed by hovering
a 6 px strip (`auto-hide`), like the side panel's own rail but scoped to Scratch:

- Hover in: 180 ms delay; hover out: 600 ms delay; stays open while a flyout is
  open or a tool is held.
- Contains every tool, grouped: **Draw** (pen, highlighter), **Shape** (line,
  arrow, rectangle, ellipse), **Erase** (eraser), **Utility** (clear, background
  style), plus select at the top.
- Each group is a single button with a corner marker. **Hover 250 ms or press and
  hold** opens a flyout listing the group's tools with name + shortcut; clicking
  a flyout item both arms it and makes it the group's face. Exactly the Adobe
  "hold to see more tools in a category" behaviour.
- Pinning: click the group's corner marker (or press its shortcut twice) to pin
  the flyout open; `Esc` or clicking elsewhere closes it.
- Keyboard: `1`–`7` keep their current meaning (pen…eraser). `Shift`+number
  cycles within that group rather than swallowing the number.

### 2.3 Where the old controls go
Width, opacity and background already live in Properties → Scratch Board;
colour stays on the island. Nothing is removed that exists today.

## 3. Interaction spec (values to lock before coding)

| Behaviour | Value |
|---|---|
| Island fade in/out | 120 ms ease-out / 140 ms ease-in |
| Island auto-collapse | pointer > 120 px away for 700 ms |
| Rail reveal delay | 180 ms in, 600 ms out |
| Flyout open | 250 ms hover, or 300 ms hold |
| Flyout close | 120 ms after leaving both button and flyout |
| Group marker | 6 px triangle, bottom-right, accent colour |
| Escape | closes flyout → then collapses rail → then leaves Scratch |

Accessibility: every flyout item is a real `<button>` with an accessible name;
the rail is reachable by keyboard (`Tab` into it, arrows within a group); focus
is restored to the group button when a flyout closes; nothing is hover-only.

## 4. States the implementation must handle

1. Scratch inactive — island and rail hidden entirely; top toolbar unchanged.
2. Scratch active, select tool — island visible, canvas behaves like Board view.
3. Drawing tool armed — island collapsed to puck, rail still reveals on hover.
4. Flyout open — island hidden, rail pinned; drawing disabled while the flyout
   has focus.
5. Presentation / MoodLock — both hidden (read-only modes).
6. Narrow window (< 900 px) — island shrinks to icons only; rail keeps width.
7. Touch/pen only — hover reveal also opens on pen-barrel press already handled
   by the middle-click path; no gesture depends on a wheel.

## 5. Migration

- Keep `#scratch-toolbar` and its ids in the DOM for one release, hidden behind
  the new island, so any plugin or shortcut referencing the old ids keeps
  working; remove in the following release.
- `scratch-board.js` exposes `setTool`, `getTool`, `isToolArmed` already — the
  island is a new renderer over the same state, not a second source of truth.
- Persist `scratchIslandX/Y`, `scratchRailPinned` in settings via the existing
  path (`settings.json`, not localStorage).

## 6. Verification

- Tool state survives reload and profile switch.
- Every shortcut still arms the same tool after the island lands (compare against
  `shortcuts.js`'s current map).
- Island never covers the status bar or the minimap at 100%, 50% and 200% zoom.
- Flyout reachable and closable by keyboard alone.
- No regression to the middle-drag zoom added for issue #27 while a tool is
  armed.

## 7. Effort / risk

Medium. New CSS + a new renderer module; no drawing-engine changes. The risk is
gesture conflict: hover-reveal plus hold-to-open plus middle-drag zoom must be
ordered explicitly (rail hover is pointer-position only, so it cannot steal a
drag). Build the island first, rail second, flyouts third — each step is
shippable on its own.

## 8. Decisions needed

1. Island floating over the canvas, or docked bottom-centre of the canvas frame?
2. Does the rail replace the top-bar Scratch section entirely, or live beside it
   for one release?
3. Pin gesture: corner-marker click, shortcut double-press, or both?
