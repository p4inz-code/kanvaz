# Auto-update UX: a real progress bar — plan only

*No implementation. Companion to `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`.
Everything here is about how the existing updater is presented, not about
changing how it downloads.*

---

## 1. What exists today

- `electron-updater` in the main process (`src/main.js:3401`): manual check,
  `autoDownload = false`, `autoInstallOnAppQuit = true`, and events for
  `checking-for-update`, `update-available`, `update-not-available`,
  `download-progress`, `update-downloaded`, `error`.
- `download-progress` already sends `{ percent }` to the renderer
  (`src/main.js:3430`).
- The renderer turns that into **toasts at 25% milestones**
  (`src/app.js:212-226`) — explicitly chosen because `toast()` cannot update in
  place and a per-event toast would spam.
- Available/downloaded both open a dialog; errors go through
  `KanvazAutoUpdateSupport.friendlyError` (`404`, `403`, offline wording).
- Platform support is honestly gated: portable Windows and unsigned macOS fall
  back to the release page (`supportFor`).

So the plumbing is complete. The gap is entirely presentation: a 4-step toast is
not a progress bar, and there is no persistent place to look while it downloads.

## 2. The model that is missing

One update state, owned by `app.js`, rendered in two places:

```
idle → checking → up-to-date
                → available → downloading → ready → installing
                → error (retryable)
```

Store: `{ state, version, percent, bytesPerSecond, transferred, total,
errorKind }`. Toasts stop carrying progress entirely; they keep only the
"available" and "ready" announcements, if that.

## 3. Surfaces

### U1 — Titlebar update pill (primary)
A small pill in the titlebar, left of the window controls, visible in every
state except `idle`/`up-to-date`:

- `checking`: spinner + "Checking…"
- `available`: dot + "v9.9.0 available" (click opens the details dialog)
- `downloading`: a **real progress bar** — 120 px track, accent fill, percent
  label — with a *Cancel* action on hover
- `ready`: accent "Restart to update" button (one click → confirm → install)
- `error`: muted "Update failed" with a *Retry*

The pill is the persistent answer to "where is it?"; the dialog becomes the
detail view, not the only view.

### U2 — Details dialog with a real bar
Replace the milestone text with:
- a 100% bar (height 8 px, rounded, accent fill, subtle inner track),
- percent + transferred/total (e.g. "42% · 31 MB of 74 MB"),
- speed ("4.1 MB/s") when `bytesPerSecond` is reported,
- ETA in seconds when both speed and remaining bytes are known,
- *Cancel download* and *Pause* (pause only if `electron-updater` supports it;
  if not, cancel is the honest option — do not fake a pause).

### U3 — Automatic check, opt-in
Today it is explicitly manual ("never automatic", `src/ui.js:1532`). Add
**Settings → General → Check for updates on launch** (off by default, preserving
the current promise), and when on, run the same check 10 s after boot so it never
competes with startup. Downloads still require an explicit click.

### U4 — Errors that name the fix
`friendlyError` already maps 404/403/offline. Extend the mapping with:
- disk full (`ENOSPC`) → "Not enough space — free some and retry"
- signature/codesign failure on mac → the existing "unsupported build" path
- a generic case that shows the raw message behind a *Details* toggle
  (the same pattern as the error system plan, `docs/ERROR_SYSTEM_PLAN.md`).

### U5 — One clear restart story
`autoInstallOnAppQuit` already installs on quit. Say so: the `ready` state's
dialog should offer **Restart now** and **Install on next quit**, and the titlebar
pill should stay in `ready` until one is chosen. No silent installs while a board
is dirty without asking — route through the existing save/confirm path.

### U6 — Portable / unsigned builds
Keep the honest fallback, but give it a real button: "This build can't update
itself — open the release page" with the version comparison already shown. Never
present a progress bar for a path that cannot finish.

## 4. Copy

| State | Text |
|---|---|
| checking | "Checking for updates…" |
| up to date | "Kanvaz is up to date" (toast, 3 s) |
| available | "Kanvaz v{version} is available" |
| downloading | "Downloading update… {percent}%" |
| ready | "Update ready — restart to install" |
| error | "Couldn't update: {reason}" + Retry |

Short, present tense, no exclamation marks, no "successfully".

## 5. Verification

- Simulate progress with a mocked `update-download-progress` stream at 0, 18,
  63, 99, 100 — the bar must never jump backwards or exceed 100.
- Cancel mid-download leaves the app on the old version and clears the pill.
- Ready → "Install on next quit" → quit → relaunch installs (packaged build only;
  document as untestable in dev).
- Portable build shows the fallback, never a bar.
- Keyboard: pill and dialog actions reachable; `Esc` closes the dialog without
  cancelling a download.

## 6. Effort / risk

S–M. No updater changes beyond reading fields already emitted. Risk is entirely
in state drift (a cancelled download leaving `downloading` painted), so the state
machine must be explicit and single-sourced.

## 7. Decisions needed

1. Automatic check on launch: opt-in (proposed) or on by default with an opt-out?
2. Does the pill live in the titlebar, the status bar, or both?
3. Pause support: implement only if `electron-updater` exposes it, otherwise omit.
