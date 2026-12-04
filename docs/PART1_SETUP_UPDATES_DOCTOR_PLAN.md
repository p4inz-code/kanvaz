# Part 1: setup, updates, Doctor and trust

*Planning document, written 2026-12-03. The owner split the work into two parts
and put this one first. Part 2 is `docs/RELEASE_9.9.0_MASTER_PLAN.md` (the card
frame, Settings, keys, themes and motion). Nothing here is built. Open decisions
are written down at the end instead of guessed.*

## Goal

A person who downloads Kanvaz should trust it within the first minute and be
able to recover without help when something breaks. That means four things work
together:

1. A setup that looks like Kanvaz and says plainly what it will do.
2. An update path that is honest, visible and safe to interrupt.
3. A built-in Doctor that finds problems and repairs them, with a backup first.
4. Support one click away from every screen, with a report that never leaves the
   computer unless the person sends it.

Kanvaz stays offline by default, unsigned, free and account-free. Nothing in
this plan adds telemetry or a signing requirement.

## 1. What exists today

| Area | Today |
|---|---|
| Installer | Stock NSIS wizard with a branded sidebar. Per-user default, directory choice, desktop and Start Menu shortcuts, "Open with" entries for about 50 file types. `build/installer.nsh` is generated |
| Updates | `electron-updater` in `src/main.js`: manual check only, `autoDownload` off, install on quit. Progress arrives as toasts at 25% steps. Portable Windows and unsigned macOS fall back to the release page. Metadata is `latest*.yml` on the GitHub release |
| Errors | `src/errors.js`: 16 coded errors, a 25 entry session log, `classifyError`, Export debug info in Settings, Advanced |
| Recovery | Autosave and recovery folder per profile, `.kanvaz.tmp` backups, a recovery dialog, Reset Kanvaz (settings and cache) |
| Diagnostics | "Run diagnostics" exists, but only for Map View |
| Support in the app | None. No link to the guide, Troubleshooting, the Discord, issues or the donate page anywhere in `src/` |
| Release pipeline | Draft release, builds, `verify-release`. 9.8.8 went out without a macOS build and without `latest-mac.yml`, with the verify job skipped |

## 2. The custom installer

### 2.1 What is possible

NSIS cannot draw a rounded card. Three honest routes:

| Route | What the person sees | Risk |
|---|---|---|
| A. Branded NSIS pages | Welcome, options, progress, finish, with Kanvaz art, colors and copy. Native square dialogs | Low. Stays on the pipeline that already works |
| B. Branded NSIS plus a first-run window | Route A, then on first launch a rounded dark window in Kanvaz itself, with the reference layout | Low to medium. The window is HTML, so it can look exactly like the reference |
| C. A custom setup program with its own HTML window that drives the NSIS installer silently | Exact reference look from the first click | High. Progress from a silent NSIS run is coarse, the updater expects a normal NSIS install, and every installer bug becomes ours |

Recommendation: A then B, in that order, in the same release. Do not build C.
The reference look is delivered by the first-run window, where Kanvaz controls
every pixel.

### 2.2 Setup flow (route A)

1. Welcome. K mark, one line of copy, and a plain list of what setup will do:
   install the app, add a Start Menu entry, register "Open with", keep boards
   where they are. A short note on the Windows warning: "Windows may say the app
   is from an unknown publisher. Choose More info, then Run anyway. Here is why."
2. Options. Install for me (default) or all users, install folder, desktop
   shortcut, Start Menu shortcut, "Open with", launch when done.
3. Install. The normal progress bar. No fake progress.
4. Finish. Open Kanvaz (default), Read the guide, Show release notes.

The uninstaller uses the same art, one confirmation, and removes the app only.
It never deletes boards or settings unless the person ticks a box that says so.

Rules from `docs/INSTALLER_PLAN.md` stay: silent installs and updater runs skip
every custom page, `build/installer.nsh` stays generated, custom macros live in
`build/installer-ui.nsh`.

### 2.3 First-run window (route B)

Opens once, after the first launch. Dismissible with Escape, never blocks the
board, never asks for an account.

- Left: artwork and one line about Kanvaz.
- Right: short choices. Theme (Dark, Light, Follow Windows). How you work (VFX
  and 3D, illustration, game art, other), which only picks a starter template and
  grid style. Check for updates on launch (off by default). Watch a 20 second
  tour, or skip.
- A trust panel: "Kanvaz stores boards on this computer. It has no account and no
  analytics. It contacts the internet only when you press Check for updates or
  Browse plugins." With links to Privacy and the source.
- Two actions: a quiet Skip and an accented Start.

The reference image shapes only the composition and tone. It is not in the
repository and is another product's UI, so it must be shared again before design
work starts.

## 3. The update backend

### 3.1 State and surfaces

One update state owned by `src/app.js`, drawn in two places: a titlebar pill and a
details dialog with a real progress bar. The full design is in
`docs/AUTO_UPDATE_UX_PLAN.md` (U1 to U6) and is adopted as written, including
"Restart now" and "Install on next quit".

### 3.2 What the backend adds

- **A static update manifest.** `update.json` published on the guide site (GitHub
  Pages): latest version, one line of notes, a `severity` of normal or security,
  and per platform availability (windows, mac, linux). The app reads it only when
  the person presses Check for updates, or on launch if they opted in. It lets
  Kanvaz say "9.9.1 is out, the macOS build is not ready yet" instead of failing,
  and it never needs a server.
- **Pre-update snapshot.** Before an update installs, copy `settings.json`,
  `recent.json` and the profile list into `doctor-backups/pre-update-<version>/`.
  A bad update can then never take the person's settings with it.
- **Crash-loop guard.** If the first launch after an update crashes twice within
  a minute, the next launch opens the Doctor in safe mode and offers a link to
  download the previous version.
- **Integrity.** `electron-updater` already checks the sha512 in `latest.yml`. The
  Doctor adds a visible "Verify this download" helper that shows the SHA-256 of
  the installed build next to the published one.
- **Honest platform limits.** Portable Windows, the zip, and unsigned macOS
  cannot update themselves. They get a clear button to the release page, and
  never a progress bar.

### 3.3 Release pipeline changes (prerequisite)

- `verify-release` must check that `latest.yml`, `latest-mac.yml` and
  `latest-linux.yml` exist and point at real files, and it must run, not skip.
- A release is not published while any build leg or the verify job is red,
  skipped or cancelled. Written into `docs/RELEASING.md` and `AGENTS.md`.
- The macOS runner needs a wait-and-retry path, not a cancel.

## 4. Kanvaz Doctor

A Doctor finds problems, explains them in plain words, and repairs what is safe.
Every repair makes a backup first and says what it did.

### 4.1 Ways in

- Settings, Advanced, "Open Kanvaz Doctor", and the Help and support menu.
- The Command Palette: "Kanvaz Doctor".
- Offered automatically after a crash loop, after a board fails to load, or when
  settings are unreadable.
- Command line, for when the window will not draw: `Kanvaz --doctor` prints the
  report, and `Kanvaz --safe-mode` starts with plugins off, hardware acceleration
  off and settings read but not written.

### 4.2 Checks

Each check has a name, a result (good, warning, problem), a plain explanation and
a fix when one is safe.

| # | Check | Fix offered |
|---|---|---|
| 1 | Install intact: app files present, version file, updater config | Link to the verified download |
| 2 | Data folder writable, free space above 200 MB | Open the folder, free space tips |
| 3 | `settings.json` parses and is current | Restore the last good copy, or reset to defaults with a backup |
| 4 | Profiles, recent list and thumbnails parse | Rebuild the list from disk |
| 5 | Recovery folder entries | Recover as a new board (a copy, never overwriting), or discard |
| 6 | Recent boards: file exists, opens as a zip, `board.json` parses, asset hashes match | Show which cards are damaged, offer `.kanvaz.tmp` restore |
| 7 | Plugins: manifest valid, approved, API version fits, loads | Disable the one that fails, reinstall an official plugin from the release with its checksum |
| 8 | Graphics: GPU process crashes in the crash log, WebGL available for 3D | Turn hardware acceleration off with a test, then offer to keep it |
| 9 | System integration: "Open with" entries present, shortcuts present | Re-register |
| 10 | Blender path valid | Open the picker |
| 11 | Network, only when asked: can reach the release host and the guide site | Show which hosts updates and the plugin catalog need |
| 12 | Antivirus hint: the app file is missing or locked | Link to the Troubleshooting entry on antivirus warnings |

### 4.3 The repair engine

- Backups go to `doctor-backups/<timestamp>/` inside the data folder. The Doctor
  never deletes a board, only copies it.
- "Fix all safe items" runs every fix that is reversible. A fix that could lose
  data is listed separately and needs its own confirmation.
- Every action is written to a Doctor log the person can open.
- Undo for the last repair run restores from its backup folder.

### 4.4 The report

A plain text report: version, OS, build type (installer, portable, zip), the check
results, the last errors with their ids. Home folder names are replaced with `~`,
the same rule the crash log already uses. Buttons: Copy, Save as file, and Report
a problem, which opens a prefilled GitHub issue in the browser. Nothing is sent
automatically.

### 4.5 Code shape

- `src/doctor-checks.js`: pure Node, no Electron, so `test/doctor-test.js` can run
  every check against fixture data folders with deliberately broken files.
- `src/doctor.js`: the window and its IPC (`doctor-run`, `doctor-fix`,
  `doctor-undo`).
- The checks reuse the board container validator, the plugin loader and the path
  guard that already exist.

## 5. Support links and trust in the interface

- **Help and support menu.** A `?` menu next to the account button (the help button
  that exists today opens the shortcuts overlay and moves into it): Guide,
  Troubleshooting, FAQ, Kanvaz Doctor, Report a problem, Release notes, Join the
  Discord, Privacy, Support development.
- **Report a problem.** Opens a GitHub issue with the version, OS, build type and
  Doctor summary already filled in, for the person to review before sending.
- **About screen.** Version, build type, MIT licence, source link, and a "What
  Kanvaz stores" panel with real paths and an Open data folder button, plus a plain
  line about network use.
- **Errors.** Adopt Error1 to Error3 from `docs/ERROR_SYSTEM_PLAN.md`: a short id,
  severity, Copy and Details, and a Help link that opens the guide's page for that
  code.
- **Guide pages.** Kanvaz Doctor, Updates, error codes, How to report a problem,
  Verify your download.

## 6. Order of work

1. Pipeline hardening (3.3). Nothing ships safely without it.
2. The update state machine, pill, dialog, manifest and snapshot (3.1, 3.2).
3. Doctor checks and repair engine with the Node test, then safe mode and the
   crash-loop guard (4).
4. Doctor window, Help and support menu, About, error toasts (4.1, 5).
5. Installer pages, uninstaller, then the first-run window (2). This needs the
   reference image and a Windows test pass.
6. Guide pages, release notes, release.

Each step: `npm run lint`, `npm run validate`, a live test in a scratch profile,
screenshots, and the plan updated before the next step. The installer step also
needs a fresh install, an upgrade, a repair and an uninstall on Windows 11 at 100,
125 and 150 percent, plus a silent install and an update run that show no page.

## 7. Acceptance

- A fresh install, an upgrade and an uninstall all work, and boards and settings
  survive an uninstall.
- An update shows a real progress bar, can be cancelled, and never leaves the
  pill in the wrong state.
- The Doctor finds each deliberately broken fixture and repairs it, with a backup
  that restores.
- `--safe-mode` starts when plugins or GPU are the cause of the failure.
- A report copied from the Doctor contains no personal folder names.
- Every screen has a route to support within two clicks.
- `verify-release` fails a release that lacks a platform build.

## 8. Risks

- Custom NSIS pages can break silent installs and the uninstaller. Test those
  first.
- The Doctor touches user data. Backups first, copies not moves, and no
  destructive default.
- Unsigned builds still warn. Nicer setup copy explains it, it does not remove it.
  Code signing stays out of scope.

## Process rule: design in a web preview first

Decided by the owner on 2026-12-03. Every UI and UX design change, in either part,
is built first as a browser preview in `demo/`, shown to the owner, and only
implemented in `src/` after the owner says go. A preview is a design reference,
not shipped code, and it uses real screenshots of the app for scale. This covers
handles, the title bar setting, Adjust picture, themes, panel backgrounds, the
Settings layout, the setup pages, the first-run window, the Doctor window and the
Help and support menu.

## 9. Decisions made, and what is still open

Answered by the owner on 2026-12-03:

| Question | Answer |
|---|---|
| Installer route | Branded setup pages, then a rounded first-run window. The preview is designed as the final look, and the route is confirmed after the owner has seen it (see 9.1) |
| Install folder and all users | Keep both, on the options page. Per-user stays the default |
| Update check on launch | Off by default, offered in the first-run window |
| Update feed | A static `update.json` on the guide site |
| Support channels | GitHub issues, Discord and email |
| Sending reports | Never automatic. Copy, save, or open a prefilled issue |
| Release shape | One 9.9.0 with both parts, shipped once |
| macOS dmg for 9.8.8 | Rebuilt when the owner says go |
| Setup pages | Four: Welcome, Options, Install, Finish. Then the first-run window on first launch |
| Look and feel | Custom Kanvaz made look, real infographics, very smooth motion, nothing that reads as a template |
| Scope | The custom installer is for Kanvaz only (changed 2026-12-03). Kanvaz Mini keeps its plain installer. Kanvaz Link is on hold and not confirmed. Other apps may reuse the shell later, but nothing is built or promised for them |
| First-run theme default | The Kanvaz palette (Dark) |
| Uninstaller | One confirmation, a thorough and honest cleanup (see 9.2), boards and settings kept unless a box is ticked |
| Silent installs | Only when the person ticked background auto-update. A first install is never silent unless an admin passes the silent flag |
| Help path | Make a GitHub issue, or run the Doctor, and if it persists email the owner with a prefilled message from setup, the launcher or the Doctor |

### 9.1 The "unknown publisher" warning

The warning is Windows SmartScreen. It depends on code signing and on the
reputation of the signing certificate, not on how the installer looks, so a custom
setup cannot remove it. It was not checked why the owner's other apps do not show
it. The likely causes are signing, earned reputation, or an install path that skips
the check.

Plan: keep the short, friendly Welcome note until signing exists. Code signing is
now a planned item, not out of scope. Free signing for open source (SignPath
Foundation) and low-cost cloud signing (Azure) are options to check for
eligibility, region and cost before any promise is made. Neither is verified yet.

### 9.2 What the uninstaller removes

Listed on its own screen so nothing is a surprise: the app files, the registry keys
Kanvaz created ("Open with" entries and the uninstall entry), shortcuts, caches and
temp files. It never touches another app's keys. It keeps boards and settings
unless the person ticks a box. A removal log is written before the window closes.

### 9.3 Route C, to be decided after the preview

A shared look across apps is what route C gives (a custom setup window that drives
the NSIS installer silently). The risks stay: progress from a silent NSIS run is
coarse, and the updater expects a normal NSIS install. Decide after the owner has
seen the preview. If C is chosen, the updater is tested first and every step above
still applies.

### 9.4 Support standard for the project

Every issue gets a fast, kind, specific reply. A fix is confirmed live before it is
called fixed. A public note says what is being worked on. In app help is the Doctor,
the Help and support menu, and error messages with an id and a Copy button. If a
request will not be built, the reply says so and gives the reason. Contributors are
named in the release notes.

Still open:

1. The installer reference image. It is another product's UI and is not in the
   repository. `docs/INSTALLER_PLAN.md` describes its composition, and the preview
   can start from that description.
2. The email address shown in the Help and support menu and used in the prefilled
   message.
3. Whether code signing joins 9.9.0 or follows it.
4. Names: "Kanvaz Doctor", `--doctor` and `--safe-mode` are proposed and not
   confirmed.
