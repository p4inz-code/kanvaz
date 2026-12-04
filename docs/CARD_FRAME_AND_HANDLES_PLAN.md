# Card frame, resize handles and picture-in-frame

*Status 2026-12-03: resize handles and the corner shape / image border
setting are implemented locally and not pushed. Picture-in-frame and the
per-card corner override are still plan only. Follows
`docs/THEMES_SPACING_AND_SETTINGS_PLAN.md` and
`docs/CROP_TOOL_PLAN.md`, and takes over the visual half of issues #25 and #26.
Reference behaviour: Canva's "adjust image inside frame" (double-click the
picture, the frame stays put and the picture pans/zooms inside it).*

---

## 1. The two complaints, stated plainly

1. **Every image card is beveled.** `--radius-card: 14px` is applied to `.card`
   (`src/main.css:1567`) with `overflow: hidden`, so an image is clipped by a
   14 px rounded frame and a 1 px border. There is no way to get square corners.
   On a 200 px thumbnail that radius eats visible picture; on a screenshot with
   its own rounded content it looks like a double bevel.
2. **The resize handles are too small.** `.resize-handle` is
   `clamp(10px, 3.2cqw, 20px)` — 10 px on a small card — drawn as nothing but a
   filled circle with a 1.5 px ring (`src/main.css:1980`). At the zoom levels
   where people actually arrange a board, they read as specks, and they sit
   exactly on the corner where the rounded clip already hides part of the card.

## 2. Frame shape: give the picture back its corners

### F1 — Corner shape setting
New setting `cardCorners`, three values, applied as injected CSS in
`applySettings()` (the same mechanism as Card shadows / Hide image chrome — no
card rebuilds, no file format change):

| Value | Radius | Feel |
|---|---|---|
| `square` | 0 | pixel-exact; screenshots and UI references |
| `soft` | 6px | subtle, default for new installs |
| `round` | 14px (today) | the current look |

Rules:
- Applies to `.card` and to the 3D child radii that mirror it
  (`calc(var(--radius-card) - 1px)` in `.card-model3d .model3d-viewport` and
  `.card-model3d .card-bar`), so a square board never shows one rounded 3D card.
- Per-card override in Properties → **Corners** for image and GIF cards only,
  stored as `card.corners` (`'inherit' | 'square' | 'soft' | 'round'`), added to
  the `buildFullCardRecord` whitelist and the load sanitiser.
- Default: `soft`. The current `round` stays available; nothing is forced on
  existing boards, because the stored value is absent and `inherit` resolves to
  the global setting.

### F2 — Border: none, hairline, or accent
Today the card always has `1px solid var(--color-border)`, and issue #24's
`hideImageChrome` already turns it transparent. Split that into a real choice:

- `imageBorder`: **None** / **Hairline** (default) / **Accent** (accent colour at
  35% opacity).
- `hideImageChrome` keeps its current meaning (bar + border off together); the
  new setting controls the border on its own, so someone who wants a quiet
  picture but still wants the title bar can have it.
- Border must stay a *painted* border, not `outline`, so it still occupies the
  same box and no card shifts when the setting changes.

### F3 — Square corners and the selection outline
When `square` is chosen, the accent selection ring must follow the same 0 radius
(`--radius-card` is used by the selected shadow ring) — otherwise the card is
square but the glow around it is round.

## 3. Picture-in-frame (Canva behaviour)

The model: a **frame** (`card.w/h`) and a **picture** inside it. Today the
picture is `object-fit: cover` and nothing can move it, so the only way to
choose what is visible is to resize the frame (which cuts more or less off).

### P1 — Adjust mode
`Shift` + double-click an image or GIF card enters **Adjust picture**:

- The frame stays exactly where it is; handles hide; a thin accent outline and a
  small hint ("Drag to move · Scroll to zoom · Esc to finish") appear.
- Drag moves the picture inside the frame (clamped so no empty edge is exposed
  while `cover` is active).
- Scroll zooms the picture inside the frame, anchored at the pointer.
- `Enter`, `Esc`, or clicking outside commits. `Shift`+double-click again
  re-enters with the previous values.
- Right-click inside Adjust mode offers *Reset picture position*.

Why `Shift`+double-click, and not just double-click: double-click is already
"open/rename/expand" on some card types, and `Shift` is already the modifier that
means "the frame, not the picture" after issue #25's fix — so the inverse
gesture is `Shift` + double-click = "the picture, not the frame". It also cannot
collide with the `Shift`-drag that frees frame proportions.

### P2 — Data
`card.fit = { x, y, zoom }` (fractions of the picture's visible box; `x`/`y` in
[-1, 1], `zoom` in [1, 4]). Applied as `object-position` + a CSS `scale()` on the
`<img>`, so it stays GPU-cheap and non-destructive.

- Whitelist in `buildFullCardRecord`, validate on load (numbers, clamped), and
  fall back to `{0,0,1}` when absent.
- Export (`src/cards-export.js`) must apply the same transform, or exports will
  not match the board. This is the one place that needs real care.
- Annotation sampling (`src/annotate.js:756`) already maps cover/contain
  coordinates; it must include `fit` or the eyedropper will sample the wrong
  pixel.

### P3 — Relationship to crop (#26)
Crop changes *which pixels the card keeps*. Adjust changes *which part of them is
visible in the frame*. Both are non-destructive, both store fractions, and the
crop tool can simply start from the `fit` transform the user already dialled in.
Build P1/P2 first: it is the smaller surface and it answers issue #26's "let me
choose what is visible" without baking anything.

## 4. Resize handles, redone

### H1 — Size and hit area
- Visible handle: **14 px** minimum at 100% zoom, growing to 22 px on large
  cards — but clamped in **screen space**, not `cqw`, so a card does not grow
  giant handles just because its own width grew.
- Invisible hit area: **24 × 24 px** minimum, extending outside the card corner
  (corner handles only). Pointer capture starts on the hit area, not the dot.
- Edge handles (`ml`, `mr`, `tc`, `bc`) get a visible 4 px bar inset from the
  edge, with the same 24 px hit depth, instead of the current single dot.

### H2 — Shape and state
- Corners: rounded squares (2 px radius) rotated 22.5°, filled accent with a
  2 px canvas-coloured ring — reads as a control, not a bullet.
- Edge bars: 4 × 24 px pills, accent, same ring.
- Hover: scale 1.25 + ring lightens. Active drag: 1.4 + ring to accent-white.
- At minimum card size the handle pair collapses to a single visible dot on each
  side rather than overlapping three circles.

### H3 — Cursor map
`nwse-resize` / `nesw-resize` / `ns-resize` / `ew-resize` per handle, already
partly correct; add `not-allowed` when the card is locked (MoodLock,
presentation) instead of silently doing nothing.

### H4 — Handle placement vs rounded corners
Handles currently sit on the border box corner, so on a `round` frame half the
circle overlaps the clipped corner. Inset corner handles by the active radius
(`0 / 6 / 14`) so they sit on the visible frame edge at every corner setting.

## 5. Verification

- Corners: switch Square → Soft → Round with image, GIF, 3D, text and colour
  cards open; no card moves, no 3D child keeps a stale radius.
- Fit: adjust a picture, save, reload, export — board, reload and export match.
- Handles: measurable at 100%, 50% and 200% zoom; drag every handle; confirm
  Shift-drag still frees the frame and Shift+double-click never starts a drag.
- Square + selected: selection ring radius matches the card.
- No regression to issue #24's chrome toggle when both settings are on.

## 6. Effort / risk

| Piece | Effort | Risk |
|---|---|---|
| F1/F2/F3 corner + border settings | S–M | Low (injected CSS, one new card field) |
| H1–H4 handles | S | Low (CSS only, plus inset maths) |
| P1/P2 picture-in-frame | M–L | Medium — export and annotate must both honor `fit` |
| P3 crop integration | — | Moves into `docs/CROP_TOOL_PLAN.md` |

Handles are the cheapest visible win and should ship first; corners second;
picture-in-frame last, because it touches export.

## 7. Decisions needed

1. Default corner shape for new installs: `soft` (proposed) or keep `round`?
2. Should `Shift`+double-click be the adjust gesture, or plain double-click with
   a modifier for the old behaviour?
3. Is per-card corner override worth it, or is the global setting enough?
