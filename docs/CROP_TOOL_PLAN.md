# Crop tool: plan (issue 26)

*Status: planned, not started. Written 2026-12-02 against 9.8.7, which
includes the image-resize, image-chrome and zoom-drag work. Nothing here is
built yet.*

The request (issue 26, with the reporter's Krita video): a separate crop tool for
images — drag the corners, press Enter to confirm — and, from issue 25, cropping
should be the deliberate action rather than something resize does by accident. That
second half now ships: an image card in Cover fit scales by the picture's own
proportions when resized, and Shift resizes the frame freely.

## The one real decision

**Crop should be non-destructive** — stored per card, reversible, applied at render
time — and not baked into a new file/`dataUrl`.

Reasons, in this repo's own terms:

- Everything else that looks like an edit already works this way: annotations are 0–1
  fractions of the card size, brightness/contrast/saturation are CSS filters, flips
  are two booleans. Baking a crop would be the only edit that destroys pixels.
- Undo becomes one `KanvazHistory.push()`, exact and cheap. Baking needs a new
  `dataUrl` per crop, which also bloats every `.kanvaz` save.
- A crop can be reset, or refined later, without loss. A destructive crop can't.
- Export can still be destructive *at export time* (see Export below), which is the
  only place a truly cut file is wanted.

If the owner prefers destructive-to-the-file crop, it's the same tool, minus the
data model below and plus a re-encode step; the interaction layer doesn't change.

## Data model

One new per-card field, in 0–1 fractions of the image's **natural** size so it
survives moves, resizes and DPI changes:

```js
card.crop = { x: 0.1, y: 0.1, w: 0.6, h: 0.6 }   // null/absent = no crop
```

Invariants, enforced on load and on apply: all four finite numbers, `w > 0`,
`h > 0`, `x + w <= 1`, `y + h <= 1`, `x >= 0`, `y >= 0`. Anything else is
dropped to `null` rather than repaired, matching how `objectFit` is validated
today.

Touch points (all hand-maintained whitelists — easy to miss one):

1. `src/cards.js` `buildFullCardRecord()` — add `crop: c.crop || null` next to
   `objectFit`. This is the persistence whitelist; the code comment there already
   warns it must be kept in sync by hand.
2. `src/cards.js` load-time sanitising, beside the existing
   `['cover','contain','fill','none','scale-down'].indexOf(c.objectFit)` check.
3. Shared cards: crop is *content* like `objectFit`, so it belongs in the shared
   content fields (`setSharedCardContent` / the merged `sharedContent` branch near
   the load sanitiser), not in `SHARED_CARD_INSTANCE_FIELDS`. Cropping a shared
   card updates every board it appears on — the same promise the README makes.

## Rendering

The `img` in `buildImageCard`/`buildGifCard` keeps one element; the crop is
applied with `object-view-box`, supported by the Chromium this app already ships
(Electron 45):

```css
object-view-box: inset(<y*100>% <right*100>% <bottom*100>% <x*100>%);
object-fit: cover;   /* unchanged */
```

- `object-view-box` crops the source *before* fit, so an existing Cover card keeps
  filling its frame with only the cropped region, and a Fit card letterboxes the
  cropped region. No new DOM, no wrapper, nothing to rebuild on apply — flip a
  style property and the existing hover/resize/annotation code keeps working.
- Reset crop = remove the property.
- A 1px inset border or subtle vignette on the cropped card in the editor is
  optional; the board itself shouldn't mark cropped cards (Krita doesn't either),
  and `Properties` can show "Crop 60% × 80% · Reset".

## Interaction

A modal, not an on-canvas mode — the export dialog already proves the pattern
(`cards-export.js`), and it means no new tool state in `canvas.js`'s input
handling (the part that has been the most fragile this year: Scratch Board
tool-armed guards, marquee vs pan, and now Ctrl-drag zoom).

1. `Right-click → Crop…` on an image/GIF card (`src/app-ui.js`, next to the
   existing image-only "Image fit:" row at `app-ui.js:568`).
2. The dialog shows the *whole uncropped* picture, contained, over a dark
   checkerboard. The current `card.crop` (or the full image) is drawn as a crop
   rectangle: 8 handles (4 corners + 4 edges), a dimmed outside, rule-of-thirds
   guides, and a live `1024 × 768` readout in source pixels.
3. Drag to adjust; corners keep free proportion (no Shift lock — a crop box is
   never expected to lock to the source ratio; the issue's own Krita example drags
   freely).
4. **Enter** applies, **Esc** cancels (same keys as the rest of the app), plus
   Apply / Cancel buttons and a `Reset crop` in the dialog.
5. Apply does: clamp, write `card.crop`, update the `img` style, one
   `KanvazHistory.push()`, `KanvazApp.markDirty()`, `emitCardEvent('cardUpdate')`.
   Cancel writes nothing at all.
6. Escape from the dialog must restore keyboard focus to the board and must not
   leave a card drag or marquee half-armed — the dialog is modal, so it needs the
   same `blurActiveEditIfAny` treatment the canvas already uses.

Smaller alternative, if a dialog feels too heavy: reuse the Scratch Board's
overlay-canvas pattern for an on-card crop mode. Same data model and same apply
step; more input state to get right, so it's the fallback, not the default.

## Everything else that must follow the crop

1. **Natural size / Reset size** (`resetSize`, `resizeToNatural`): must use the
   *cropped* pixel size, not `naturalW × naturalH`, or Reset size un-crops the
   card. Also the image-resize fix from issue 25 should derive its ratio from the
   cropped region (`crop.w`/`crop.h` × natural aspect), not the raw image.
2. **Annotations** need no change — they're already fractions of the card box —
   but anything that maps a point from card space into image pixels does:
   `KanvazAnnotate.sampleColorAt` (`src/annotate.js:756`) computes `cover`/`contain`
   offsets itself; `object-view-box` has to be folded into that math or the
   eyedropper samples the wrong pixel on a cropped card.
3. **Export** (`src/cards-export.js:44`): `img.src = c.dataUrl` then draw. It must
   draw only the crop source rectangle (`drawImage(img, sx, sy, sw, sh, 0, 0, w, h)`),
   so an exported PNG is the cropped picture, not the whole picture squeezed into
   the card's aspect. This is where the crop genuinely becomes destructive, which
   is the right place for it.
4. **Adobe/PSD/AI previews** are a separate render path (largest-rendition image
   in `adobe-preview.js`); cropping those is a later increment, and the label can
   say so rather than silently doing nothing.
5. **GIF cards**: crop the frame box, never the animation. `object-view-box` does
   this correctly for free.
6. **Video** is explicitly out of scope for the first version (the issue is about
   images). `object-view-box` would work the same way later.

## Checks and release

- `npm run lint` and `npm run validate` clean; `node test/syntax-check.js` stays
  at 0.
- A new `test/crop-test.js` in the plain-node style of the other suites: clamping
  and the four invariants, `null` on garbage input, the persistence round-trip
  through `buildFullCardRecord`, and crop reaching a shared card.
- The bar this repo already sets: a live Electron pass on a real board — crop an
  image, resize it, save, reopen, export, undo, reset, and one shared card on two
  boards. Changing a picture's pixels can't be verified from code alone; if that
  pass can't happen, say so rather than claim it.
- A minor version (crop is a new feature): CHANGELOG entry, `README` file-format
  note if the field is documented, guide page if the owner wants one.

## Sequence

1. Data model, persistence whitelist, load validation, shared-content handling,
    `resetSize`/`resizeToNatural`, and the resize ratio from issue 25. No UI yet;
   crop set by hand in a test should already render correctly.
2. The dialog: rectangle, handles, Enter/Esc, Apply/Reset/Cancel, undo.
3. Export, eyedropper, Properties row, context-menu entry.
4. `test/crop-test.js`, the live pass, CHANGELOG, release.

Steps 1 and 3 are the risky part; the dialog in step 2 is mostly UI and is the
piece that can be iterated visually.
