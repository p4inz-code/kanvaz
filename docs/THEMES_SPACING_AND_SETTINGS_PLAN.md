# Themes, spacing and settings v2 — plan only

*No implementation. Companion to `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`
(A7, A8) and an update to the older `docs/SETTINGS_UX_PLAN.md`.*

Goal: make the app feel less cramped, give it a theme set worth choosing from,
and finish the settings reorganisation that v7.x started.

---

## 1. Where the design system actually stands

- 53 design tokens in `src/main.css` (`--color-*`, `--radius-*`, heights,
  fonts). Dark and light are two full token overrides; a plugin theme is a third
  override injected as CSS by Theme Creator (`data-theme` on `<html>`).
- Height tokens exist: titlebar 36, statusbar 26, toolbar 44, card radius 14.
- **No spacing scale.** Panel padding is inline per render
  (`src/ui.js:723` — `padding:0 16px 16px`), rows use their own numbers, and
  card bar padding is local. This is the single biggest blocker to "more
  spacious" being a consistent change rather than a pile of one-off tweaks.

## 2. Spaciousness: a real scale first

### S1 — Add a spacing scale (prerequisite)
Define, in `:root` only:

```
--space-1: 4px;   --space-2: 6px;   --space-3: 8px;
--space-4: 12px;  --space-5: 16px;  --space-6: 24px;
--space-7: 32px;
```

Rules: no new hardcoded padding/margin in panel and toolbar CSS. Because the
tokens are variables, a later "compact / comfortable / spacious" density toggle
becomes one override block instead of a rewrite — which is the same lever
Tailref exposes as *interface density*.

### S2 — Panel rhythm
- Content pane padding `0 16px 16px` → `--space-3 --space-5 --space-5`.
- One consistent row height for every settings row (`min-height: 34px`), so
  toggles, selects and number fields stop disagreeing.
- Group labels get `--space-6` of top margin, rows `--space-1` apart. Currently
  a header and its first row are as tight as two rows are.

### S3 — Chrome breathing room
- Toolbar 44 → 48 (`--toolbar-h`), with icon buttons keeping 30 px hit boxes and
  gaining `--space-2` between groups. Verify against the guide screenshots after,
  not before.
- Card bar drops from 52 px min-height only if the title/meta pair still fits at
  the smallest card width; measure, do not guess.
- Side panel rail 30 px buttons are correct for the rail; do not grow them.

### S4 — Density option (after S1 only)
`Settings → Appearance → Interface density`: Comfortable (default) / Compact.
Implemented as a single `[data-density="compact"]` block that overrides the
spacing tokens. No per-component work, no layout forks.

## 3. Settings v2

Current structure (`renderSettingsInto`, `src/ui.js:707-800`): Appearance,
General, Canvas & Input, Files & Search, **Preview Quality** (one row), Plugins,
Advanced → Diagnostics / Plugin Dev / Reset. 22 settings.

### G1 — Kill the last single-setting section
Fold `previewQuality` into *Appearance* (it is a visual-quality choice). The
older plan's own rule: a heading must group at least two related settings.

### G2 — Section order by task, not by module
1. **Appearance** — theme, density, grid, shadows, image chrome, animations
2. **Canvas & Input** — pan, zoom gesture, snap, double-click, always-on-top
3. **General** — startup, delete confirmation
4. **Files & Search** — autosave, default width, Smart Search, preview quality
5. **Plugins** — unchanged
6. **Advanced** — collapsed, unchanged (Diagnostics / Plugin Dev / Reset)

### G3 — Row descriptions
Every setting whose label cannot be understood in one read gets a muted second
line (the issue-#24 and #27 toggles already read as sentences; `gridSnapIncrement`
and `previewQuality` do not). Descriptions come from the search index that
already exists, so there is one source of text, not two.

### G4 — Reset per section
`Reset` today is global. Add a per-section "Reset to defaults" link in the
section header, reusing the same defaults map. Global reset stays in Advanced.

### G5 — Search
`SETTINGS_SEARCH_INDEX` + `jumpToSettingRow` already exist. Two gaps to close:
the search field should live in the pane header (always visible, not scrolled
away), and a zero-result state should say which terms were tried instead of an
empty list.

### G6 — Appearance gains two shape controls
`cardCorners` (Square / Soft / Round) and `imageBorder` (None / Hairline /
Accent) sit in Appearance next to the existing issue-#24 toggle. Implemented as
injected CSS like every other appearance setting; details in
`docs/CARD_FRAME_AND_HANDLES_PLAN.md` F1 and F2.

## 4. Themes

### T1 — Built-in theme set (8 new, 10 total)
Same token contract as dark/light, one `:root[data-theme="<id>"]` block each.
Proposed set, each defined by canvas + surface + one accent:

| id | Mood | Canvas | Accent |
|---|---|---|---|
| `midnight` | near-black, cool | `#08090C` | `#7AA2FF` |
| `graphite` | neutral grey studio | `#1B1B1E` | `#E0E0E6` |
| `paper` | warm light, low glare | `#F4F0E8` | `#B4552D` |
| `sage` | muted green, calm | `#151A16` | `#8FBF9F` |
| `plum` | dark violet studio | `#16121C` | `#C79BF2` |
| `sand` | warm dark, desert | `#1D1915` | `#E0A45C` |
| `ocean` | deep blue, high contrast | `#0A1622` | `#4FB3D9` |
| `mono` | true greyscale, zero hue | `#101010` | `#DDDDDD` |

Rules: every theme must pass the existing contrast pairs (text on surface,
accent on canvas, error/success on surface) before it ships. `mono` is the
accessibility/colour-blind baseline; `paper` is the only light-family theme
besides `light`.

### T2 — Theme registry instead of an inline array
Today `themeOptions` is rebuilt inside `renderSettingsInto`. Move the built-in
list into one `THEMES` array (`id`, `name`, `family: 'dark'|'light'`, `accent`)
so the settings select, a future gallery, the About screen and the guide all
read the same source. Plugin themes keep appending after it.

### T3 — Theme gallery (settings)
A grid of swatch cards (canvas, surface, accent) above the select, with the
active one ringed. This is the Tailref feature that makes ten themes feel like a
feature rather than a dropdown. Keyboard reachable, no hover-only affordance.

### T4 — Theme Creator honesty
Fix the two hardcoded colours (`official-plugins/theme-creator/main.js:32`,
`:107`) so its preview uses the tokens it is editing. That also clears the last
two real lint warnings.

## 4b. Theme strength: what makes a theme feel designed

The owner's note: the current built-in themes should be "more strong and worth
using". Today dark is one accent over three near-identical surfaces
(`#0E0E10` / `#1A1A22` / `#22222C`) and light is the same ramp inverted. That is
a tint, not a theme: there is one accent, no hover/pressed states, and every
surface sits within ~8% luminance.

### T5 — Grow the token contract
Add tokens every built-in theme must define (no inheriting dark's values):

```
--color-accent-hover      accent lightened 8%
--color-accent-pressed    accent darkened 12%
--color-accent-fg         text/icon colour ON an accent fill
--color-surface-elevated  one step above surface, for popovers
--color-canvas-2          second stop for the canvas gradient
--color-border-strong     selected/focused border
--shadow-card-rest        per-theme card shadow (light needs a softer one)
--shadow-card-lift        hover elevation
```

Rules: the surface ramp must span at least 4 perceptible steps (canvas →
surface → surface-2 → elevated), and the accent must have a real `-fg` pair so
buttons stop borrowing `--color-text-inv`.

### T6 — Give the canvas depth
A single flat fill makes a board read as a document, not a workspace. Per
theme, define either a very subtle radial gradient (default) or a flat fill for
`mono`/`paper`. This is one declaration per theme, no new machinery, and it is
the difference the reference's screenshots show most strongly.

### T7 — Stronger default dark/light before adding new themes
Before shipping eight new themes, widen the existing two:
- Dark: canvas `#0B0B0E`, surface `#17171F`, surface-2 `#20202A`, elevated
  `#26263200`, border `#33333F` — more separation at the same contrast budget.
- Light: keep `#FFFFFF` cards but drop the canvas to `#EAEAF0` so cards lift off
  the page instead of dissolving into it.
Both changes are measurable (contrast ratios), not taste — measure before and
fter and record the numbers in the test.

### T8 — Theme-aware chrome details
Selection ring, snap guides, marquee fill, grid dots and the minimap all
currently pick fixed alphas. Each theme should set `--color-selection` and let
those surfaces read it, so a `paper` theme does not get a dark-canvas selection
wash.

## 5. Verification plan

- Contrast: compute ratios for the pairs above in a small test (no browser
  needed) and fail the build on < 4.5:1 body text / < 3:1 large text.
- Density: screenshot-free check that every panel row has equal height at both
  densities (DOM measurement in the port-test style, if a headless pass exists).
- Themes: switch every theme while a board with image, colour, text and 3D cards
  is open; no token should fall back to a dark default in a light theme.

## 6. Effort / risk

| Phase | Effort | Risk |
|---|---|---|
| S1 spacing tokens | S | Low — additive |
| S2/S3 rhythm + chrome | M | Medium — touches many rules; verify with screenshots |
| G1–G5 settings | M | Low |
| T1/T2 themes + registry | M | Low |
| T3 gallery | M | Low |
| T4 creator fix | S | Low |
| S4 density toggle | S after S1 | Low |

Do S1 before anything else in this document; every later step assumes it.
