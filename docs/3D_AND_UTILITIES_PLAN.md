# 3D and utilities — plan only, referenced against TailRef Studio

*No implementation. Reference studied: `Roxsmb/tailref` (TailRef Studio 1.4.4,
GPL-3.0-or-later). Companion to
`docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md` (A9, A10).*

Rule for this document: **borrow the feature shape, never the code.** TailRef is
GPL-3.0-or-later and Kanvaz is MIT, so nothing may be copied from its source;
everything below is an independent design written from its public README and
feature list.

---

## 1. What TailRef ships that Kanvaz does not

From its README, restricted to the 3D and utility surface:

- **Pose3D**: a built-in two-figure mannequin, plus FBX / GLTF-GLB / OBJ import;
  bone posing with IK and gizmos; Maya and Blender navigation; camera, lighting
  rig and HDR environment; capture of beauty, alpha, depth, normal and wireframe
  passes up to 8K, sent straight to the reference board.
- **Image editor**: multi-select grading (saturation, brightness, contrast,
  warmth, opacity), rotate 90° left/right, flip H/V, crop with presets and free
  crop, palette extraction.
- **Palettes**: extracted colour cards that sit next to the image on the board.
- **Non-destructive FX stack**, brush library, `.abr` import/export, layers with
  masks, trash with restore, project backups and crash recovery.
- **Interface**: ten built-in themes, custom palettes, interface skins, UI
  density/scale, searchable settings hub, ten UI languages.

## 2. What Kanvaz has today

- 3D card: Shaded / Normals / Matcap / Wireframe / Albedo / Alpha / UV checker,
  plus plugin-registered modes (`src/model3d-modes.js`), turntable, per-card
  up-axis, Low/Medium/High preview quality, careful GPU disposal.
- Colour cards with a manual palette strip (`src/cards.js:2954`).
- Multi-select, per-card flip, undo history, profiles, task tracker, map view.

Not present: any lighting/environment control, any capture from a 3D view to the
board, any palette extraction, any 90° rotation, any batch transform.

---

## 3. Track 3D

### 3D-0 — Scope decision (blocks the rest)
Two different products live under "3D":
**(a)** a better *viewer* for models dropped on the board, and **(b)** a *posing
workspace* with a mannequin and IK. (a) fits the app's identity. (b) is a second
application inside the first, and TailRef needed a mannequin rig, gizmos, IK and
an HDR pipeline to do it. **Recommendation: build (a) fully, park (b)** unless
the owner explicitly wants a posing arc.

### 3D-1 — Navigation parity (small, useful)
Kanvaz inherits OrbitControls. Add a navigation preset (Blender / Maya / CAD)
mapping orbit, pan and zoom to the same gestures already documented for the
canvas, so a user who learned the board's middle-drag zoom for issue #27 is not
surprised by a different convention inside a 3D card. Expose it in
*Canvas & Input*, not per card.

### 3D-2 — Lighting and environment presets (medium)
Not an HDR loader — a lighting rig:
- Three-point studio (key / fill / rim), flat "matcap-like" ambient, and a
  neutral environment for inspection.
- Background: transparent, solid theme surface, or a two-colour gradient that
  follows the active theme.
- Exposure slider, and a "reset lighting" action.
All of it per card, persisted on the card record; no image files, no external
assets, no network. This is the largest visible quality jump for the least risk.

### 3D-3 — Capture to board (medium, high value)
The utility that makes the viewer a workspace: **Capture view** → renders the
current camera at the current preview quality, creates a new image card on the
board beside the model card, and records the source card id so the image can be
traced back.
- Passes: Beauty first. Alpha and Wireframe are one line each once the renderer
  already has those modes; Normals/Depth later if wanted.
- Resolution: derived from preview quality, capped (propose 2048 for High) so a
  capture cannot stall the board.
- Storage: PNG `dataUrl` on a normal image card — no new card type, no new
  persistence path.
- Must reuse the existing dispose discipline so the capture does not leak the
  renderer.

### 3D-4 — Pose mannequin (large, parked)
If it is ever taken on: mannequin + bone selection + rotation gizmos + IK
targets + pose library. Explicitly out of scope for this plan; listed so the
decision is recorded rather than rediscovered.

---

## 4. Track U — utilities

### U1 — Palette extraction from an image (medium, high value)
Right-click an image card → *Extract palette* → k-means (k = 5 or 8) over a
downsampled copy → a colour card (or a palette strip on an existing colour card)
placed next to it. Runs in a worker, exactly like the existing `.pur` and paint
workers, so a 4K image cannot freeze the board. No new dependency.

Decisions: k fixed at 5, or a small choice (3/5/8)? Does the palette card keep a
link back to the source image?

### U2 — Batch transform on a selection (small)
While more than one card is selected: rotate 90° left/right, flip H/V applied to
every selected image card. Today flip is per card and rotation does not exist.
For image cards this is a CSS transform plus a stored `rotation` field; for
export it must be baked (`cards-export.js` already redraws into a canvas).
Careful: a rotated card's resize/annotate maths assume axis-aligned bounds —
either keep rotation 0/90/180/270 only, or store the transform and skip
non-multiples of 90 for the first release.

### U3 — Trash with restore (medium)
Delete currently relies on undo history. Tailref's trash is recoverable across
sessions. Check `history.js` first: if undo already covers accidental delete in
the same session, this is only worth doing if deletes survive a reload. Plan:
a board-local `trash` array in the `.kanvaz` container, *Restore last deleted* in
the context menu, and pruning at save. Do not build a trash UI before that check.

### U4 — Export formats (small, needs a check)
`src/cards-export.js` draws cards to a canvas. Confirm which formats it writes
today before promising WebP/AVIF/PDF parity with the reference; the plan item is
"add formats the canvas encoder already supports", not a new exporter.

---

## 5. Data model impact

| Feature | New fields | Where |
|---|---|---|
| 3D-2 lighting | `card.lighting = { rig, exposure, background }` | card record + `buildFullCardRecord` whitelist |
| 3D-3 capture | none (creates a normal image card) | — |
| U1 palette | none (creates colour card) | — |
| U2 rotation | `card.rotation` (0/90/180/270) | card record + load sanitiser + export |

Any new field must be added to `buildFullCardRecord`'s whitelist **and** the load
sanitiser, or it silently disappears on save (the same class of bug as the
`objectFit` check).

## 6. Ordering inside this doc

1. 3D-1 navigation (S)
2. 3D-2 lighting presets (M)
3. 3D-3 capture to board (M)
4. U1 palette extraction (M)
5. U2 batch transform (S–M)
6. U3 trash — only after the `history.js` check
7. U4 export formats — only after the exporter check

## 7. Verification

- 3D: a card with each mode still renders after the lighting rig lands; disposal
  still runs on delete (existing test `model3d-modes-test.js` covers the modes).
- Capture: no renderer leak after 10 captures; card count and board size sane.
- Palette: worker returns 5 swatches from a known fixture; no main-thread stall.
- Rotation: save, reload, export — the rotated result matches the preview.

## 8. Decisions needed

1. Is posing (3D-4) in scope at all? (Recommendation: no.)
2. Capture resolution ceiling for High.
3. Palette count fixed at 5, or user-chosen 3/5/8?
4. Rotation: 90° steps only, or arbitrary angle in a later pass?
