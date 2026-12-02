# Settings redesign: measured layout audit

*Planning reference. The numbers below were measured from the live demo
`demo/settings-redesign/index.html` in the browser preview at 1000 by 820, not
estimated. The demo is not app code and nothing in `src/` has changed.*

## 1. The model

The side panel content is 260 px wide (`src/main.css:235`), so six labelled tabs
cannot fit. The chosen navigation is one button in the header that opens the
section list in the air, and the section you pick replaces the content.

Sections, in order: Appearance (with personalization merged in), General,
Canvas & Input, Files & Search, Plugins, Advanced.

## 2. Measured rectangles

Coordinates are relative to the browser viewport. The panel is offset because the
demo page centers it; subtract `panel.x` for panel-relative values.

| Element | x | y | w | h |
|---|---|---|---|---|
| Panel | 347 | 32 | 260 | 640 |
| Header | 347 | 33 | 259 | 44 |
| Section button | 499 | 40 | 95 | 28 |
| Search row | 347 | 77 | 259 | 45 |
| Search field | 359 | 85 | 235 | 28 |
| Content | 347 | 121 | 259 | 550 |
| Section heading | 361 | 141 | 231 | 22 |
| First row | 361 | 169 | 231 | 45 |
| First label ("Theme") | 361 | 182 | 38 | 17 |
| First control (select) | 480 | 176 | 112 | 30 |
| Open section list | 400 | 75 | 196 | 203 |
| List item | 406 | 80 | 185 | 32 |

Panel-relative: content starts at 0, 89 with 259 by 550; usable content width is
231 px (260 minus the 2 px border and 14 px padding each side); the section list
sits 7 px under the button and ends 11 px inside the panel's right edge.

Counts: 33 rows across the six sections, 6 list items at 32 px each.

## 3. Findings

1. **Rows are 45 px, not 34 px.** The row has `min-height: 34px`, but a 30 px
   control plus 7 px padding top and bottom makes every row 44 to 45 px. If 34 px
   is the rhythm you want, controls come down to 26 px and padding to 4 px. If
   touch comfort wins, keep 30 px controls and call the rhythm 44 px. Do not write
   34 into the plan while the panel renders 45.
2. **The section button is 95 px wide** for "Appearance" and caps at 150 px. The
   longest label, "Files & Search", fits at 95 to 110 px, so the cap is enough.
3. **A label plus a 112 px select leaves 119 px** for the label at the 231 px
   content width. "Show Home Screen on startup" wraps to two lines there, which is
   fine at 17 px line height, but it makes that row taller than its neighbours.
4. **The list overlaps the content, not the panel edge.** It is 196 px wide
   inside a 260 px panel, so it never clips, and it is 7 px under the button so
   the pointer does not leave the button when the list opens.
5. **All six items are visible at once** (203 px list), so no scrolling is needed
   and there is no hidden-section trap.

## 4. What the demo proves

- Section switching from the header button, including close on Escape and click
  outside, and focus returning to the button.
- Search across every section: switch, smooth scroll to the middle, background
  highlight, no size change, so no jitter.
- Remembered section through `localStorage`, which stands in for
  `settingsSection` in `settings.json`.
- Advanced sections closed by default, each with its own disclosure.
- Real toggle state and real select controls, no fake states.

## 5. What the demo cannot prove

- The Electron panel itself. The demo is a browser page; the real panel is 260 px
  inside a frameless window with its own scrollbar and display scaling. The
  before-and-after capture at 100% and 125% Windows scaling is still outstanding.
- Keyboard traversal from the real app's focus manager, which the demo only
  approximates.
- Drag, resize or MoodLock interaction on top of the open panel, since the demo
  has no board behind it.

## 6. Next step

You test the demo, then show the reference you mentioned. After that: adjust the
row rhythm decision (34 px or 44 px), then the demo becomes the spec for the
`ui.js` change, and the app panel is checked against the same rectangles.
