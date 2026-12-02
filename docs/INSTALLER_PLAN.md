# Custom Windows installer plan

*Status: planned, build later. This document decides the shape and the
constraints. No installer code is changed yet.*

## Goal

A Windows setup that looks like Kanvaz and feels calm, without turning the
release pipeline into a science project. The current installer is a stock NSIS
assisted wizard with a branded sidebar. The owner wants something closer to the
attached reference: a dark, rounded surface, artwork on one side, a short list
of choices on the other, and two clear actions.

## References

1. **The owner's attached reference.** A dark rounded dialog with artwork on the
   left, five checkboxes on the right, a short text field and two actions, one
   quiet and one accented. It is a cancellation survey, so only the composition
   and tone are borrowed: one clear question, short options, no clutter. The
   image is another product's UI and is not committed to this repository.
2. **Kinoz**, the owner's offline media player. The useful lesson is in the MINK
   installer note: a thin setup wrapper that never shows the full wizard, while
   the product itself owns the parts users read. Kinoz is GPLv3, so this plan
   borrows the approach, not the code.
   - https://github.com/p4inz-code/kinoz
   - https://github.com/p4inz-code/mink/blob/HEAD/docs/implementation/INSTALLER.md
3. **Outlinedesk**, the owner's production planner. The reference is the calm,
   task-first copy and the shared P4inz visual language, not its installer
   internals.
   - https://github.com/p4inz-code/outlinedesk

Reference Engineering shapes the split below: decide what each surface is for
before styling it. Patil, A. (2026). *Reference Engineering* (Version 1.0.0).
P4inz Interactive Labs.

## Decision

Keep electron-builder and NSIS. Do not move to Inno Setup or a custom
bootstrapper for this.

Reasons:

- NSIS is already wired into CI, updates, file associations, checksums and the
  release verifier. Replacing it risks the 8-releases-with-no-installers class
  of failure for a visual gain.
- `electron-builder` supports the pages this plan needs through the existing
  `include` file: `customWelcomePage`, `customPageAfterChangeDir`,
  `customFinishPage`, `customHeader`, `customInit` and `customInstallMode`.
  Source: https://www.electron.build/nsis
- NSIS is a native wizard. It will not render a pixel-perfect rounded card with
  soft shadows. Pretending otherwise leads to a worse setup and a fragile
  script.

The custom reference look belongs in the app's first-run window, where Kanvaz
controls every pixel. The installer stays short: welcome, options, progress,
finish. Personalization that needs rich UI moves into the app after launch.

## Two phases

### Phase A: branded NSIS pages

- Welcome page with the K mark, "Kanvaz", one line of copy, and a short list of
  what setup will do: install the app, add a Start Menu entry, register "Open
  with" for supported files, keep boards where they are.
- Options page: Install for me (default) or All users. Create desktop shortcut.
  Create Start Menu shortcut. Register "Open with". Launch Kanvaz when done.
- Progress page with the normal NSIS bar. No fake progress.
- Finish page: Open Kanvaz (default), Read the guide, Show release notes.
- Uninstaller uses the same art and one confirmation, then removes the app. It
  never deletes boards or user settings unless the user asks.

### Phase B: first-run window in Kanvaz

This is where the reference layout actually fits. After the first launch, a
single window can offer:

- Theme: Dark, Light, or Follow Windows.
- A short "How do you work?" choice: VFX and 3D, illustration, game art, other.
  It only picks the starting template and grid style; it is not telemetry.
- Create a desktop shortcut if setup did not.
- Watch a 20 second board tour or skip.

This window is HTML and CSS, so it can carry the rounded card, the art panel and
the two-button layout without fighting NSIS. It must be dismissible with
Escape, must not block the board, and must never require an account.

Phase B is the one that makes Kanvaz feel like Kanvaz. Phase A makes the setup
stop looking generic. Ship A first, then B.

## Page flow

1. Welcome (custom page, only in the assisted installer).
2. Install mode and options (custom page after the directory page).
3. Install files.
4. Finish.

That is four screens including progress. No license wall, no newsletter, no
upsell, no bundled plugin. The MIT licence stays linked, not forced.

## Visual rules

| Rule | Value |
|---|---|
| Sidebar | 164 by 314 px, 24-bit BMP, existing NSIS limit |
| Header | 150 by 57 px, 24-bit BMP, for inner pages |
| Background | `#0B0B0E` |
| Surface | `#17171F` |
| Text | `#EDEDF2`, secondary `#A7A7B4` |
| Accent | `#7C5CFC`, used for the primary action only |
| Type | Segoe UI, 9 to 12 pt in NSIS, 13 to 15 px in the app window |
| Corners | Not imitated inside NSIS. Real radii only in the app window |
| Copy | Short, plain, no exclamation marks |

Assets to produce:

- `assets/installer-sidebar.bmp` (exists, regenerate only if the wordmark
  changes).
- `assets/installer-header.bmp` (new).
- Optional welcome and finish art for Phase B, exported from the same source as
  the app.

## Implementation shape

- `build/installer.nsh` is generated by `tools/gen-nsis-associations.js` and
  must stay generated. Do not hand-edit it.
- Add `build/installer-ui.nsh` for the custom page macros and include both files.
  `package.json` `nsis.include` becomes an array:
  `["build/installer.nsh", "build/installer-ui.nsh"]`.
- `build/installer-ui.nsh` uses `nsDialogs.nsh` for the custom pages and reads
  the same page text as Phase B where possible.
- Keep `oneClick: false`, `perMachine: false`,
  `allowToChangeInstallationDirectory: true`, and the current shortcut and
  association behavior. The options page may turn shortcuts off, but the
  default stays on.
- File associations stay on by default because they are already a shipped
  promise. The options page may expose them, but turning them off must remove
  exactly the entries `customUnInstall` already removes.
- Silent install and updater runs must skip every custom page. Check
  `${Silent}` and `${isUpdated}` before showing anything. An update that stops
  on a welcome page is a release blocker.

## Acceptance

- Fresh install on Windows 10 and Windows 11 at 100%, 125% and 150% scaling.
- Per-user install with no admin prompt. All-users install prompts once and
  installs to Program Files.
- Desktop shortcut, Start Menu shortcut, "Open with" and auto-update still work.
- Uninstall removes the app, shortcuts and registry entries, and leaves boards,
  settings and plugins alone.
- Silent install (`/S`) completes with no visible page. An update run does the
  same.
- A failed install does not leave a half-written app that still launches.
- `tools/verify-release.js` passes on the built assets, and the installer still
  appears in `SHA256SUMS-windows-latest.txt`.
- Screenshots of every page at 100% and 125% are added to `docs/media/` before
  the release note claims the installer was redesigned.

## Risks

- **NSIS custom pages are fragile.** A bad macro can break silent installs or
  the uninstaller. Test silent and update paths first, not last.
- **The uninstaller is generated separately.** Art and text must be set for both
  the installer and uninstaller, or the pair looks unfinished.
- **Unsigned builds still warn.** A nicer installer does not remove SmartScreen.
  Keep the README wording about "More info, then Run anyway".
- **Code signing is still out of scope.** Do not add a certificate requirement
  to this plan.
- **The generated associations file can be overwritten.** Keep custom macros in
  a separate file so a regeneration never deletes the UI.

## Open questions

1. Is the welcome page worth one extra click, or should setup open directly on
   the options page? Proposed: welcome, because the app is unknown to a first
   time user and the page explains what will be installed.
2. Should "All users" be offered, or keep per-user only? Proposed: offer it, but
   keep per-user as the default.
3. Should file associations be a checkbox, or stay automatic? Proposed: stay
   automatic in Phase A, expose the choice only if users ask.
4. Does Phase B ship in the same release as Phase A, or one release later?
   Proposed: one release later, so the installer can be tested on its own.

## Release gate

The installer change cannot ship until:

1. Silent install and update install both skip custom pages.
2. Fresh install, upgrade, repair and uninstall each pass on Windows 11.
3. The uninstaller uses the same art.
4. `npm run validate` and `tools/verify-release.js` pass.
5. The release notes show real screenshots of the new pages.

Until then, the stock wizard stays. A half-branded installer is worse than a
plain one.
