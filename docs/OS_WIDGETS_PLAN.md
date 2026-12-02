# OS widgets: replace every native control — plan only

*No implementation. Companion to `docs/THEMES_SPACING_AND_SETTINGS_PLAN.md`.
The rule the owner has already stated for the Task Tracker applies app-wide:
"no native/white OS chrome anywhere."*

---

## 1. Audit: what is still native

The app already custom-builds more than it doesn't. This is the honest remainder,
checked in source rather than assumed.

| Surface | Implementation | Verdict |
|---|---|---|
| Task Tracker checkbox | `.kanvaz-checkbox` — `appearance:none`, hand-drawn tick | **Custom, correct** (`src/main.css:1059`) |
| Media volume slider | `appearance:none` + `::-webkit-slider-thumb` | **Custom, correct** (`src/main.css:2838`) |
| Scrollbars | `::-webkit-scrollbar`, 6 px, themed thumb | **Custom, correct** (`src/main.css:3684`) |
| Colour picker (cards, annotate) | `KanvazColorPicker` modal | **Custom, correct** |
| **Scratch colour swatch** | `<input type="color">` | **Native — replace** (`src/index.html:221`) |
| **Export dialog selects** | `<select>` with default arrow, no `appearance:none` | **Native — replace** (`src/main.css:3589`) |
| **Export dialog range** | `<input type="range">` + `accent-color` only | **Native — replace** (`src/main.css:3600`) |
| Number fields (settings) | `type="number"` with browser spinners styled away at best | **Half-native — replace** |
| Settings theme select | `<select>` rendered by `buildRow` | **Native — replace** |
| Window controls | Custom titlebar buttons | Custom, correct |
| File open/save | OS dialog | **Keep native** — it *should* be the OS |

So: four widget types account for every remaining piece of foreign chrome —
**select, range, number, colour**. Build each once, use it everywhere.

## 2. The controls

### W1 — `KanvazSelect`
- Trigger: a bordered row matching input styling, with the current label and a
  chevron that rotates on open.
- Panel: absolutely positioned listbox, 8 px radius, elevation shadow, the
  currently selected item marked with a tick (not a colour-only cue).
- Keyboard: `Enter`/`Space`/`ArrowDown` opens; `Up`/`Down` moves; `Home`/`End`
  jumps; letters type-to-find; `Enter` commits; `Esc` closes and restores focus.
- Optional `search: true` for the theme list once it grows past ~8 entries.
- ARIA: `role="combobox"` on the trigger, `aria-expanded`, `aria-activedescendant`
  on options; the panel is `role="listbox"`, options `role="option"`.
- Becomes the single renderer behind settings selects, export selects and the
  theme picker — replacing three separate `<select>` sites.

### W2 — `KanvazRange`
- Custom track (4 px, `--color-surface-3`, accent-filled to the thumb), custom
  thumb (12 px circle, accent, 2 px ring), focus ring on the thumb.
- Value bubble on drag for opacity/zoom-style controls, suppressed for
  fine-grained ones.
- `Shift` for coarse steps, `Alt` for fine, matching numeric inputs elsewhere.
- Keyboard: arrows step, `PageUp/PageDown` jump, `Home`/`End` ends.
- Replaces the export-dialog range and the inline opacity/volume sliders that are
  currently one-off implementations.

### W3 — `KanvazNumber`
- Text input with `inputmode="decimal"`, no browser spinners, a paired
  minus/plus stepper on the right (30 px hit targets), clamping on blur rather
  than per keystroke (so typing "10" does not become "1" → "10" mid-entry).
- Invalid input reverts to the last valid value and gives a single shake, not a
  toast.
- Replaces every `type="number"` in settings.

### W4 — `KanvazColorField`
- A swatch button that opens the existing `KanvazColorPicker`, plus a hex text
  field and a "reset to theme default" action.
- Replaces the scratch toolbar's `<input type="color">`. That one is the most
  visible remaining native control: it opens the OS colour dialog on click,
  which is exactly the inconsistency the owner flagged.

## 3. Shared behaviour (one implementation, not four)

- **Focus ring**: one `:focus-visible` token (`--focus-ring`), 2 px accent at
  60%, offset 2 px. Currently focus styling is per-component and inconsistent.
- **Disabled**: 45% opacity, no hover, `aria-disabled` — never a native grey
  that ignores the theme.
- **Reduced motion**: all open/close transitions collapse under
  `prefers-reduced-motion`, same as the guide site.
- **Zoom**: controls live in screen space; they must not scale with canvas zoom
  (the board zooms to 20%, the settings panel does not).
- **Size**: 30 px control height everywhere, matching `.rail-btn`, so settings
  rows stop disagreeing with toolbars.

## 4. Migration order (each independently shippable)

1. **W4 scratch swatch** — one control, highest visibility, smallest diff.
2. **W1 select** in export dialog, then settings.
3. **W3 number** in settings (four rows today: autosave, card width, plus any
   plugin-facing ones).
4. **W2 range** in the export dialog, then any inline sliders.
5. Retire the old one-off CSS for volume/opacity once W2 covers them.

Keep the underlying `<input>`/`<select>` in the DOM as a visually hidden native
element while migrating, so `shortcuts.js`'s "don't fire while typing in a
select" guard and existing `change` listeners keep working. Remove them only when
every listener has moved.

## 5. Verification

- Keyboard-only pass through Settings, Export and the Scratch toolbar: every
  control reachable, operable, and escapable.
- No OS-coloured or OS-shaped chrome in any dialog (visual check at 100% and
  200% scale).
- Screen-reader names come from labels, not placeholder text.
- Existing tests that assert `select` focus behaviour (`shortcuts.js` guard)
  still pass.

## 6. Effort / risk

S–M per control, all in one new `src/controls.js` with matching CSS. Risk is
regression in the two places that read native element state directly: the
shortcuts guard and export's value reads. Both keep working through the hidden
native element, which is why it stays in the DOM for one release.

## 7. Decisions needed

1. Does the theme select become searchable now, or only after the theme set grows?
2. Should `KanvazSelect` support grouped options (for a future "built-in vs
   plugin themes" split)?
