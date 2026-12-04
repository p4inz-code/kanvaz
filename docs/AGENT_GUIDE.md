# Agent guide

Read this before touching Kanvaz. It is the handoff note for any agent or
contributor who opens this folder and needs to know what is real, what is
planned, and what must not move.

## Read in this order

0. `docs/SESSION_HANDOFF_2026-12-03.md`: the most recent session. It says what
   was built, what was verified and what was not, and which bugs were left alone.
   Read it before anything else if you are picking the 9.9.0 work up.
1. `AGENTS.md`: the hard rules for code, writing and releases.
2. This file: current state and where everything lives.
3. `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`: the audit index. Its issue
table is the state before 9.8.8; 9.8.8 is published now.
4. `docs/RELEASE_9.9.0_PLAN.md`: the frame release.
5. `docs/KEYBINDINGS_PLAN.md`: rebindable shortcuts, a hard gate; the help button shipped in 9.8.8
   for 9.9.0.
6. `docs/RELEASE_9.8.8_PLAN.md`: the grid state patch for issue #32.
7. `docs/INSTALLER_PLAN.md`: the custom Windows setup, planned only.
8. `docs/QNA_PLAN_2026-12-02.md`: the planning method and open questions.

## Report before you code

The owner asked for this on 2026-12-03, when the project moved from one agent to
another. Before changing a line, read every plan in `docs/` (the list is in
"Read in this order" plus the plan table in
`docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`), then give the owner one report:
what shipped, what is sitting uncommitted in the working tree, what is gated,
which plans still have an unanswered question, and what only the owner can
decide. Do not start the UI/UX rework or the settings redesign while doing it.
Only then pick an item and implement it.

## Current state

- 9.8.8 is published as Latest. The tag is `v9.8.8`.
- **9.9.0 is a local work in progress, built by the Codebuff agent on
  2026-12-03.** Eight files are modified and nothing is committed or pushed. The
  resize handles and the corner shape / image border settings are in. The keymap
  gate, the Settings sections, the picture-in-frame work and the per-card corner
  override are not. The full log is `docs/SESSION_HANDOFF_2026-12-03.md`.
- The owner has not tested the 2026-12-03 changes in a running app yet. No
  Electron window was opened during that pass, so the handles and the two new
  Settings rows have not been seen on screen.
- macOS is missing from 9.8.8: the Electron builder refuses a `--mac` target
  anywhere but macOS, and no macOS runner was assigned. The release body carries
  a note saying so. Build it on a Mac with `--publish never`, then upload the
  dmg, `latest-mac.yml` and the macOS checksum file by hand.
- Open issues: #26 crop is the only one. #30, #32, #34 and #35 shipped in
  9.8.8.
- 9.9.0 is the card frame release, plus #31 rebindable shortcuts. The keymap is
  a hard gate: no tag or push until it passes. The UI/UX rework is held.
  Settings gets small polish only.
- The custom installer is planned, not built.
- The browser demos under `demo/` are design references. They are not shipped
  and they are not part of `npm run validate`.

## Repository map

| Path | What it is |
|---|---|
| `src/` | The Electron renderer. ES5, `var` only, no bundler |
| `src/main.js` | Main process, IPC, window and updater |
| `src/preload.js` | The IPC bridge exposed to the renderer |
| `src/shortcuts.js` | The keyboard dispatcher, hardcoded today |
| `src/ui.js` | Settings, About, Shortcuts overlay and first run |
| `src/sidepanel.js` | The left panel shell and section switching |
| `src/cards.js` | Card creation, selection, drag, resize and persistence |
| `src/canvas.js` | Pan, zoom, grid and marquee |
| `src/scratch-board.js` | Scratch Board background, tools and strokes |
| `src/map-view.js` | Map View and its own keys |
| `docs/` | Plans, guides, release procedure and screenshots |
| `docs/guide/` | The published GitHub Pages user guide |
| `test/` | The Node checks behind `npm run lint` and `npm run validate` |
| `demo/` | Browser-only design references, not shipped |
| `.agents/skills/` | Project skills, including Reference Engineering |

## Commands

```bash
npm start                 # run the Electron app
npm run lint              # static lint, must be clean except known warnings
npm run validate          # full local gate
npm run test:ports        # board-to-screen port maths in real Chromium
npm run test:format       # .kanvaz container round trip
npm run test:plugins      # plugin loader safety
```

There is no build step for the renderer. A change in `src/` is live on the next
`npm start`.

For a browser demo, serve only that folder:

```bash
cd demo/kanvaz-preview
python -m http.server 42346 --bind 127.0.0.1
```

Then open `http://127.0.0.1:42346/index.html`. Do not expose it on `0.0.0.0`.

## Hard rules

- `src/` is ES5. `var` only, no arrows, no `const` or `let`, no `forEach`.
- Run `npm run lint` and `npm run validate` before any push. The only allowed
  lint noise is the known theme-creator colour warnings.
- Every user-visible change gets a CHANGELOG entry. New versions need the exact
  `## [X.Y.Z] — DATE — SUMMARY` heading shape, because CI parses it.
- Never commit `upi-qr.jpeg`, `download.jpe` or the donate rollout folder.
- Do not push, tag or publish unless the owner says so. This guide being in the
  repo is not permission.
- UI and UX design is prototyped first as a web preview in `demo/`. The owner
  reviews it and says go, and only then does it go into `src/`. The earlier hold
  on the UI/UX rework and the Settings redesign is lifted for 9.9.0 under this rule.
- Do not build #30 or #31 before the 9.9.0 keymap plan is accepted. Rebindable
  shortcuts are a hard gate for that release, not an optional extra.
- Plans are Q&A documents. When a decision is missing, write the question down
  and leave it visible instead of guessing.
- All shipped prose follows the humanizer rules. No em dashes, no stock AI
  words, no bold mini-headings in bullets.

## Where the work is

| Work | Plan | State |
|---|---|---|
| #32 grid state | `docs/RELEASE_9.8.8_PLAN.md` | Implemented, release prepared |
| 9.9.0 card frame | `docs/RELEASE_9.9.0_PLAN.md` | Handles and corners in locally by the Codebuff agent, keymap and Settings sections pending |
| #30 help button | `docs/KEYBINDINGS_PLAN.md` | Shipped in 9.8.8 |
| #31 rebindable keys | `docs/KEYBINDINGS_PLAN.md` | Planned, hard gate |
| 9.9.0 resize handles | `docs/CARD_FRAME_AND_HANDLES_PLAN.md` | Implemented locally, unreleased |
| 9.9.0 corners and border | `docs/RELEASE_9.9.0_PLAN.md` | Implemented locally, unreleased |
| 9.9.0 Settings sections | `docs/RELEASE_9.9.0_PLAN.md` | Not started |
| 9.9.0 picture-in-frame | `docs/RELEASE_9.9.0_PLAN.md` | Not started |
| 9.9.0 per-card corners | `docs/RELEASE_9.9.0_PLAN.md` | Not started |
| Crop #26 | `docs/CROP_TOOL_PLAN.md` | 9.12.0 |
| Custom installer | `docs/INSTALLER_PLAN.md` | Planned, build later |
| UI/UX rework | none | Held by owner |

## How to verify a change

Start with the smallest check that covers the change:

- A renderer logic change: `npm run lint`, then `npm run validate`.
- A board geometry change: `npm run test:ports`.
- A `.kanvaz` format change: `npm run test:format`.
- A plugin loader change: `npm run test:plugins`.
- A visual change: run the app on a real board, check dark and light, and check
  the relevant demo at the real panel width. A screenshot is evidence, not a
  guess.

`npm run validate` is the release gate, not a suggestion. It covers syntax,
lint, the board format, the plugin loader, path and save guards, platform
labels, version consistency and more. Read `test/validate.js` before adding a
check so it goes in the right section.

## Release handoff

The full procedure is `docs/RELEASING.md`. In short:

1. Version in `package.json`, `package-lock.json`, `KanvazBoards.VERSION`, the
   README build paths, the guide markers and the overview PDF.
2. CHANGELOG section with the exact heading.
3. `npm run lint`, `npm run validate`, `npm audit --audit-level=high`.
4. Push `main`, tag `vX.Y.Z`, wait for every job.
5. Read the draft release and its assets, then publish by hand.

Never run `gh release create` for a tag. The workflow owns the draft, and a
published release made by hand makes electron-builder skip the installers.

## If you are picking this up cold

1. Check `git status`. Do not assume the tree is clean.
2. Read the plan for the item you were asked to do, not every plan.
3. Reproduce the bug or open the demo before changing code.
4. Make the smallest change that meets the acceptance list.
5. Run the smallest relevant check, then the full gate before handing back.
6. Update the plan, the CHANGELOG and this file if the state changed.

## Known traps

- `src/ui.js` writes Settings as flattened rows. A section split is planned for
  9.9.0, so do not add a new section without reading that plan.
- `src/shortcuts.js` is one long condition chain. It is being replaced by the
  keymap, so do not add a new hardcoded key there without adding it to the
  keymap plan.
- `build/installer.nsh` is generated. Hand edits disappear. Custom installer
  macros belong in a separate include file.
- `src/ui.js`, `loadSettings()`: `migrated` is computed after
  `migrateSettings()` has already set `_version`, so it is always false and a
  migration is never written back to `settings.json`. It re-applies in memory on
  every launch, so nothing looks broken, but fix it before 9.9.0 ships.
- The first frame after launch uses the defaults (`cardCorners: 'soft'`) before
  the settings IPC resolves, so an existing install can flash Round to Soft to
  Round. Harmless today, worth a guard once the migration fix lands.
- The Shortcuts overlay, the Command Palette and Settings each had their own
  copy of a shortcut label. After 9.9.0 they must all read the same registry.
- The browser demo cannot receive keyboard focus in its top strip through the
  preview tools. Use the toolbar Home icon or programmatic clicks when testing
  it.
