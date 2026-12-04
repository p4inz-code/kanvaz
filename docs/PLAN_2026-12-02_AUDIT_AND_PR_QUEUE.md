# Audit, maintenance queue and PR decisions — 2026-12-02

*Planning doc. Nothing here is implemented. Read this one first: it is the index
for the other plan drafts written the same day.*

**Update, 2026-12-03: 9.8.8 is published as Latest.** All the issues below
shipped in it, so #26 is the only issue still open. The macOS dmg is missing
because Electron cannot build a `--mac` target off macOS and no macOS runner was
assigned; the release body says so, and the macOS note is still there. The 9.9.0
work is in progress locally and not pushed: the resize handles and the corner
shape / image border settings are in, the keymap gate and the Settings sections
are not. That pass was done by the Codebuff agent, and the full log plus the
remaining order of work is `docs/SESSION_HANDOFF_2026-12-03.md`. Every plan in
this folder should be read and reported on before the next agent changes code.

**Update, 2026-12-02 evening: 9.8.7 is published as Latest with 19 assets.**
Issues #24, #25 and #27 are closed by it, so the work below is done. The next
release is planned in `docs/RELEASE_9.9.0_PLAN.md` (the card frame: handles,
corner shape, picture inside the frame). Read the issue table in section 1 as the
state before 9.8.7 shipped, and the ordering in section 5 as now complete.

Scope: a read-only audit of `main` at 9.8.7 (issues #24, #25 and #27 shipped),
the open issue/PR queue, and the drafts that already existed in `docs/`.

---

## 1. What is open right now

**Issues (4 open, all from @gabrielcamilo0321, 2026-11-30):**

| # | Title | State |
|---|---|---|
| 24 | Hide image borders and title | **Shipped in 9.8.7**, closed |
| 25 | Resizing imported images crops them | **Shipped in 9.8.7**, closed |
| 26 | Crop image tool | Open, planned for 9.12.0 — `docs/CROP_TOOL_PLAN.md` |
| 27 | Mouse shortcut for zooming | **Shipped in 9.8.7**, closed |
| 30 | Help button in the titlebar | Open, planned for 9.9.0 — `docs/KEYBINDINGS_PLAN.md` |
| 31 | Rebindable keyboard shortcuts | Open, hard gate for 9.9.0 — `docs/KEYBINDINGS_PLAN.md` |
| 32 | Grid lines return after Scratch Board | Open, patch planned as 9.8.8 — `docs/RELEASE_9.8.8_PLAN.md` |

**Pull requests (3 open, all Dependabot):**

| # | Change | Decision |
|---|---|---|
| 29 | electron 45.2.3 → 45.5.0 | **Merge** — patch-level runtime bump, only `Validate` runs |
| 28 | puppeteer-core 25.16.0 → 25.19.0 | **Merge** — devDependency only, not in the shipped app |
| 21 | puppeteer-core 25.16.0 → 25.17.0 | **Close** — superseded by #28 |

**Branches that should be deleted:** `redesign-v1` (0 commits ahead of `main`,
its last commit is the 7.8.0 merge), `claude/gifted-payne-e9b05f` (maps to
closed PR #3), and the seven stale `dependabot/*` branches whose bumps are
already in `main`.

**Order of operations:** merge #29 then #28, close #21, delete the branches,
then cut the next release with #24/#25/#27 in it.

---

## 2. Audit findings

Each finding has a file reference so it can be checked rather than trusted.

### A1 — Settings has a new single-setting section (regression of its own fix)
`src/ui.js:760` adds `{ section: 'Preview Quality' }` followed by exactly one
row. `docs/SETTINGS_UX_PLAN.md` exists specifically to kill single-setting
sections ("a section header implies a category worth grouping"). The rework
removed *Window* and *Smart Search* orphans, then introduced a third one.
**Fix:** move `previewQuality` into *Appearance* (it is a visual-quality
choice), or into *Files & Search* if 3D/PDF/Adobe are treated as media.
Cost: one row moved, no migration.

### A2 — The settings doc is stale
`docs/SETTINGS_UX_PLAN.md` says "8 section labels, 18 settings total". Current
`renderSettingsInto()` has **22 settings** across Appearance, General, Canvas &
Input, Files & Search, Preview Quality, plus Plugins and a collapsible Advanced
block with Diagnostics / Plugin Dev / Reset. Anyone planning from that doc is
planning against a UI that no longer exists.

### A3 — The scratch toolbar is at its width limit
`src/index.html:175-235` holds select + 7 tools + 2 separators + colour swatch
+ separator + clear, and its own comment records that the width/opacity inputs
were removed because the bar "got wide enough to force the WHOLE app toolbar
into horizontal overflow". Every future drawing tool costs horizontal space in
the main toolbar. This is the structural reason for the island redesign in
`docs/SCRATCH_TOOL_ISLAND_PLAN.md`.

### A4 — The lint gate produces false positives
`npm run lint` reports "possible stale version 3.7.5" at `src/app.js:722` and
`src/boards.js:324`. Both lines are SVG path data — `1.6 3.4 3.7.5-2.7` — not
version strings. A gate that cries wolf twice on every run trains people to
ignore it, which is exactly how a real stale version ships.
**Fix:** make `test/lint.js` skip matches inside quoted SVG/path strings, or
require a version-shaped token (`\b\d+\.\d+\.\d+\b` adjacent to `version`).
Cost: small, test-only.

### A5 — Two real lint warnings are still open
`official-plugins/theme-creator/main.js:32` hardcodes `#0E0E10` and `#1A1A22`,
and `:107` hardcodes `#0E0E10`. Every other surface uses CSS variables, so
Theme Creator's own preview ignores the theme it is editing. Fold into the theme
work (`docs/THEMES_SPACING_AND_SETTINGS_PLAN.md`, phase T1).

### A6 — Errors are well catalogued but poorly actionable
`src/errors.js` is genuinely good: E001–E999, a 25-entry session log, OS-code
classification, toast text that includes the real detail, `window.onerror` and
`unhandledrejection` both routed through the same catalogue. The gaps are at the
edges: no stable id to quote in a report, no copy button, no dedupe (a board of
broken media can emit one toast per card), no stack cap, and the debug export is
buried in Settings → Advanced. Full plan: `docs/ERROR_SYSTEM_PLAN.md`.

### A7 — Only two built-in themes, and no gallery
`src/ui.js:725` starts `themeOptions` as `[['dark'], ['light']]` and appends
plugin themes. There is no built-in set to choose from, no preview, and no
grouping of accent colours. Tailref ships ten built-in themes plus custom
palettes and calls its theme gallery a headline feature. Plan:
`docs/THEMES_SPACING_AND_SETTINGS_PLAN.md`.

### A8 — "Spacious" is currently hardcoded in two places
The design system has height tokens (`--titlebar-h: 36px`, `--statusbar-h:
26px`, `--toolbar-h: 44px`) and radii, but **no spacing scale**, and panel
padding is written inline (`panel.style.cssText = 'padding:0 16px 16px;'` in
`src/ui.js:723`). Any spaciousness pass without a `--space-*` scale becomes a
scavenger hunt through inline styles.

### A9 — 3D is a viewer, not a workspace
`src/model3d-modes.js` gives Shaded / Normals / Matcap / Wireframe / Albedo /
Alpha / UV checker + plugin modes, with a turntable and per-card up-axis. There
is no lighting rig, no environment, and no way to get a rendered view back onto
the board as an image — the three things Tailref's Pose3D is built around. Plan:
`docs/3D_AND_UTILITIES_PLAN.md`.

### A10 — Utilities are thinner than the reference's
Kanvaz has a manual colour-palette strip on colour cards
(`src/cards.js:2954`), multi-select, and per-card flip. It does not have palette
extraction from an image, 90° rotation, or batch transform on a selection —
all of which Tailref ships as ordinary image-editor tools. Plan:
`docs/3D_AND_UTILITIES_PLAN.md`, track U.

### A11 — Drafts are stale in three places
- `docs/PROFILES_SYSTEM_PLAN.md` says "plan only, not implemented", but
  `src/profiles.js` ships and the account menu has *Manage Profiles…*.
- `docs/SIDE_PANEL_PLAN.md` says "plan only, not implemented", but the side
  panel is the v7.x shell (`src/sidepanel.js`) with five rail sections.
- `docs/CROP_TOOL_PLAN.md` is current and maps to issue #26, but has no issue
  number in its header.

### A12 — Toast stack is unbounded
`#toast-container` is a fixed column with no cap (`src/main.css:3391`). A batch
failure (import 30 broken files) can push toasts taller than the window. Cap at
3 visible + a "+N more" row, or coalesce identical codes inside a 2 s window.

---

## 3. Maintenance queue (small, do first)

| # | Item | Effort | Why now |
|---|---|---|---|
| M1 | Fix lint false positives on SVG path data (A4) | S | Restores trust in the gate |
| M2 | Move `previewQuality` out of its own section (A1) | S | Removes the anti-pattern the settings plan named |
| M3 | Mark implemented drafts as shipped (A11) | S | Three docs currently mislead |
| M4 | Delete merged branches + close superseded PR | S | Keeps the branch list readable |
| M5 | Theme Creator colours → CSS variables (A5) | S | Clears the last two real lint warnings |
| M6 | Cap the toast stack (A12) | S | Cheapest half of the error plan |
| M7 | Add issue numbers to every plan doc header | S | The map below stays true |

Nothing here needs a design decision. Everything is a one-sitting change.

---

## 4. Draft ↔ issue map

| Draft | Issue | Status |
|---|---|---|
| `docs/CROP_TOOL_PLAN.md` | **#26** | Plan only, awaiting the non-destructive vs baked decision |
| `docs/CHANGELOG.md` → #24 entry | **#24** | Implemented, unreleased |
| `src/cards.js` resize fix | **#25** | Implemented, unreleased |
| `src/canvas.js` zoom-drag | **#27** | Implemented, unreleased |
| `docs/THEMES_SPACING_AND_SETTINGS_PLAN.md` | none yet → open issue | Plan only |
| `docs/ERROR_SYSTEM_PLAN.md` | none yet → open issue | Plan only |
| `docs/SCRATCH_TOOL_ISLAND_PLAN.md` | none yet → open issue | Plan only |
| `docs/3D_AND_UTILITIES_PLAN.md` | none yet → open issue | Plan only |
| `docs/CARD_FRAME_AND_HANDLES_PLAN.md` | **#25** (handles/frame) + **#26** (picture-in-frame) | Plan only |
| `docs/OS_WIDGETS_PLAN.md` | none yet → open issue | Plan only |
| `docs/AUTO_UPDATE_UX_PLAN.md` | none yet → open issue | Plan only |
| `docs/RELEASE_9.9.0_PLAN.md` | front page for the release after 9.8.7 | Plan only |
| `docs/RELEASE_9.8.8_PLAN.md` | patch for issue #32 | Plan only |
| `docs/KEYBINDINGS_PLAN.md` | help button and rebindable shortcuts | Plan only |
| `docs/INSTALLER_PLAN.md` | custom Windows setup | Plan only |
| `docs/AGENT_GUIDE.md` | handoff note for agents and contributors | Plan only |
| `docs/QNA_PLAN_2026-12-02.md` | question-and-answer planning, via Reference Engineering | Plan only |
| `docs/SETTINGS_UX_PLAN.md` | none — internal, largely shipped | Update, don't re-plan |
| `docs/SIDE_PANEL_PLAN.md` | none — shipped in v7.x | Mark shipped |
| `docs/PROFILES_SYSTEM_PLAN.md` | none — shipped | Mark shipped |
| `docs/STUDIO_TIER_PLAN.md` | none — separate paid product | Parked by owner |

Numbering note: issues and PRs share a counter, and #28/#29 are PRs, so the next
new issue will be **#30 or later** — assign the real number when it is opened,
not before.

---

## 5. Ordering: patch first, planned release second

The owner's decision: ship the three issue fixes as a patch, then the planned
work as the version after it.

### 5.1 Patch release (three issues) — DONE in 9.8.7
1. #24 image chrome, #25 image resize, #27 zoom-drag — shipped.
2. **M1–M3** in the same patch: lint false positives, the single-setting
   Preview Quality section, and the stale draft headers. Shipped.

### 5.2 Planned release (the one after the patch)
1. **M4–M7** plus the remaining maintenance.
   **This is now 9.9.0: `docs/RELEASE_9.9.0_PLAN.md`.**
2. **Resize handles** (`docs/CARD_FRAME_AND_HANDLES_PLAN.md`, H1–H4) — pure CSS,
   smallest visible win, and the screenshots that prompted it are in the issue.
3. **Spacing scale + settings v2** — A8 has to land before any control grows.
4. **Corner shape and image border** (F1–F3) — needs a card field and the load
   sanitiser, so it follows the spacing work.
5. **OS widgets** (`docs/OS_WIDGETS_PLAN.md`, W4 → W1 → W3 → W2).
6. **Themes** — stronger dark/light first (T7), then the gallery (T3).
7. **Auto-update pill with a real progress bar** (`docs/AUTO_UPDATE_UX_PLAN.md`).
8. **Scratch tool island** — removes the toolbar overflow ceiling (A3).
9. **Picture-in-frame** (P1–P3), then **crop (#26)** built on the same data.
10. **3D capture-to-board**, then **palette extraction + batch transform**.

Everything in 5.2 is additive to the file format except `card.corners`,
`card.fit` and `card.rotation`, so the patch release stays a clean, small diff.

## 6. Open questions for the owner

1. Crop: non-destructive region or baked `dataUrl`? (blocks #26)
2. Themes: how many built-in, and are they allowed to change the accent colour
   (which the light/dark pair currently fixes per theme)?
3. Settings: should *Plugins* stay a top-level section, or move under Advanced?
4. 3D: is a poseable mannequin in scope at all, or is capture-to-board the
   ceiling for this app?
5. Scratch island: floating over the canvas, or docked to the left edge with
   auto-hide only?
