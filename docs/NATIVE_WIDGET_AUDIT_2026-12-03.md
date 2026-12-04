# Native widget audit, 2026-12-03

*Audit only. Nothing here is changed in `src/`. It extends
`docs/OS_WIDGETS_PLAN.md`, which found four native controls. A count of the source
today finds more, and also two problems in the design previews themselves.*

The owner's rule: no OS or browser-native widget should show anywhere inside
Kanvaz. File open and save dialogs are the one exception, because the operating
system should own them.

## 1. What the app still uses

Counted in `src/*.js`, `src/index.html` and `official-plugins/*/main.js`.

| Native thing | Count | What it is | Replacement |
|---|---|---|---|
| `title="..."` tooltips | 137 | The browser's own tooltip bubble, grey or white, with a delay and no theme | One custom tooltip with the key hint (`data-tip`, `data-kbd`) |
| `<select>` | 16 (13 in JS, 3 in HTML) | The operating system draws the open list | `KanvazSelect` |
| `type="color"` | 10 | Opens the operating system colour dialog | `KanvazColorField` and the existing picker |
| `type="range"` | 8 | Browser slider, `accent-color` only | `KanvazRange` |
| `type="number"` | 5 | Browser spinner arrows | `KanvazNumber` stepper |
| `type="checkbox"` | 4 | Browser checkbox where it is not the custom one | `KanvazCheckbox` |
| `<datalist>` | 1 | Native autocomplete popup (tag entry) | A custom suggestion list |
| `confirm()` | 2 | A blocking system dialog | The in-app dialog that already exists |
| `<input>` and `<textarea>` | 15 | Native caret, selection color, spellcheck squiggle | Style the focus and selection color, turn spellcheck off where it is not wanted |
| `dialog.showMessageBox` and friends | 17 `show*Dialog` calls in `main.js` | Open and save are right to stay native. Message boxes are not | Keep open and save. Move message boxes into the in-app dialog |
| Scrollbars | Styled in 4 rules, about 7 scroll containers | Mostly themed, but a native bar still appears in places and takes layout space | An overlay scrollbar component (thin, fades out, draggable) |

The Task Tracker checkbox, the media volume slider, window controls, the colour
picker modal and the context menus are already custom and correct.

## 2. What the design previews got wrong

Found in the panel background preview on 2026-12-03:

1. **A native scrollbar** in the side panel. It was the browser's, with its own
   width and arrows.
2. **A native file input** behind the "Choose image or GIF" button. The button is
   custom, but the file chooser it opens is the operating system's. That one is
   acceptable, because choosing a file should use the system dialog.
3. **Native tooltips** from `title` attributes on the thumbnails.
4. **The cut-off panel.** The panel's background layers were placed inside the
   element that scrolls, so they scrolled away with the content and covered only
   the first screenful. The bottom of the panel then looked sliced. The fix is
   structural: the panel is a shell that never scrolls and owns the background, and
   the scrolling area is a child of it.

The full-app preview in `demo/kanvaz-redesign/` removes all four, with no native
control anywhere except the system file chooser.

## 3. Rules for every surface

- No `title` attributes. Tooltips come from one component.
- No browser form controls with their default look. Every control is built once in
  `src/controls.js` and used everywhere.
- Scrolling areas never carry the panel's background. The shell owns it.
- Selection color, caret color and focus rings use the theme's accent.
- Right-click opens the app's menu, never the system's.
- Anything the person can drag shows the app's own drag preview.

## 4. Order of work

Same order as `docs/OS_WIDGETS_PLAN.md` section 4, with two additions: the custom
tooltip goes first, because it removes 137 native bubbles in one change, and the
overlay scrollbar goes with the panel shell fix. Both ship in 9.9.0 under the
web-preview-first rule.
