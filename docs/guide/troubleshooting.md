---
title: "Troubleshooting"
layout: default
description: "Fixes for the most common problems: windows, saving, media, 3D, plugins and updates."
---

# Troubleshooting

*Verified against Kanvaz v9.9.9.*

Find your symptom below. Every answer here comes from how Kanvaz actually behaves, not guesses. If yours is not listed, [tell us](#still-stuck) and it will be added.

## Kanvaz closed without saving

The next time you start Kanvaz, a window called Welcome back lists every board it kept, with a picture of its layout, its card count and when the backup was saved. **Restore** loads them. **Discard** asks a second time before it deletes the backup, because that cannot be undone. Press Escape to decide later: the backup stays for the next start.

## Install and launch

### Windows says "Windows protected your PC" / macOS says the app "cannot be opened"

Kanvaz is unsigned, so both systems warn the first time. It is expected.

- Windows: click More info → Run anyway.
- macOS: right-click (or Control-click) the app, choose Open, confirm once.

Details: [Installation & updates](installation.html#the-first-launch-unsigned-app-warnings).

### Windows Defender or my antivirus flags Kanvaz

Some antivirus programs, Windows Defender included, occasionally flag the portable `.exe`. The name often ends in `!ml`, for example `Program:Win32/Bearfoos.AE!ml`. That suffix means a machine-learning guess, not a match to known malware. The portable build unpacks itself into a temporary folder every time it starts, and Kanvaz is not code-signed, which is what these checks are wary of. Scans of the published files with an up-to-date Defender found nothing, so this looks like a false positive, but your antivirus may still disagree.

Here is what helps:

- Check that your download is the file that was published. In PowerShell, run `Get-FileHash .\Kanvaz-<version>.exe` and compare the result with `SHA256SUMS-windows-latest.txt` on the release page.
- Use the Setup installer, or the zip (`Kanvaz-<version>-win.zip`, from version 9.8.6): unzip it and start Kanvaz from the folder. The zip does not unpack into a temporary folder.
- Only choose "Allow on device" if the checksum matches.
- If it keeps happening, report the file to your antivirus vendor as a false positive. For Defender, the form is at [microsoft.com/wdsi/filesubmission](https://www.microsoft.com/wdsi/filesubmission). Please also tell us in an [issue](https://github.com/p4inz-code/kanvaz/issues/new) so we can follow up.

### Which file do I download?

See the table in [Installation & updates](installation.html#which-file-do-i-download). In short: Windows `Kanvaz-Setup-<version>.exe`, Apple Silicon `…-arm64.dmg`, Intel Mac `….dmg` (no `-x64` in the name), Linux `.AppImage`.

## The window

### Kanvaz goes behind another app

Kanvaz is on top by default, and since v9.8.1 it re-raises itself when another app, such as ZBrush, takes the top. Check:

1. You are on v9.8.1 or newer (About screen, shortcut `I`). Older versions only set "on top" once.
2. Settings, Window and install, Always on top is on. The Command Palette entry "Toggle Always on Top" flips it.
3. The other program is not in true exclusive full-screen (some games). Nothing can draw over those. Switch the program to windowed or borderless full-screen.

More: [Always on top, Top Mode & MoodLock](working-with-other-apps.html#always-on-top).

Still going behind it? Please run the diagnostic while it is happening, so the cause can be found instead of guessed. It only reads window information, changes nothing and sends nothing. Download [`zorder-diagnostic.ps1`](https://github.com/p4inz-code/kanvaz/blob/main/tools/zorder-diagnostic.ps1), then in PowerShell run:

```powershell
powershell -ExecutionPolicy Bypass -File zorder-diagnostic.ps1 -App ZBrush
```

It lists the windows from the top of the screen stack down, marks which ones are TOPMOST or fill a whole monitor, and says where Kanvaz sits compared with the app you named. Add `-Watch 10` to sample for ten seconds and see how often Kanvaz stays above. Open an issue with the output (skim it first, it contains window titles). It also helps to say which Kanvaz version you run and whether ZBrush is in its full-screen mode or running as administrator.

### The toolbar, side panel or status bar disappeared

You are in one of the modes that hides them:

| Mode | How to leave |
|---|---|
| MoodLock | `Esc`, `Ctrl+Shift+L`, or the lock in the top-right corner |
| Presentation Mode | `Esc` |
| Top Mode | `Ctrl+Shift+T`, or move the mouse to the top edge to reveal the toolbar |
| Auto-hide toolbar (a setting) | Move the mouse to the top edge, or turn it off in Settings |

### I cannot edit anything: cards will not move

MoodLock and Presentation Mode make the board read-only on purpose. Leave the mode (`Esc`) and editing returns.

### Some cards are missing from the board

- Isolate View (`Shift+I`) hides every card except the selection. Press `Shift+I` or `Esc`.
- A card hidden with the eye icon in the Layers panel (`Shift+L`) stays hidden until you show it.
- A search or Smart Folder filter may be dimming cards. Clear the search box.

### My shortcuts do nothing

- While you are typing in a text field, most shortcuts are suspended. The always-available ones (save, open, Command Palette, Home window, Top Mode, MoodLock) still work.
- In MoodLock and Presentation Mode only a short list of keys works. `Esc` always gets you out.
- Press `?` for the live shortcut list.

## Saving and files

### "File changed on disk" appears when I save

Kanvaz noticed that the `.kanvaz` file was saved by someone or something else after you opened it, for example a teammate on a shared drive. You get three choices:

- Overwrite replaces the file with what you have now.
- Save as copy… writes yours to a new file and leaves theirs alone.
- Cancel stops, your work stays open and unsaved.

It can also appear on folders handled by a sync client (Dropbox, OneDrive, Syncthing) that rewrites a file's timestamp after you saved. If you are sure nobody else edited the file, Overwrite is safe. Two saves landing in the same instant can still collide, so treat a shared file as one-person-at-a-time. See [Known limitations](known-limitations.html).

### Kanvaz crashed. Is my board gone?

Kanvaz writes an autosave recovery file every 30 seconds. After a real crash, the next launch offers "Recover unsaved board?". Autosave is *only* a crash safety net: it never writes to your `.kanvaz` file, so save with Ctrl+S regularly. The recovery file is cleared on every clean close.

### The status bar still says "Unsaved changes"

That clears only when you save explicitly (Ctrl+S). Autosave does not clear it, by design.

### A card says "missing media"

Embedded media is checked with a hash when a board is saved and opened. If one asset in a file is damaged, only that card shows "missing media" and the rest of the board opens normally. A file-reference card (PDF and similar) shows this if the original file was moved or deleted.

### Can I open a PureRef file?

Yes: Import → PureRef file (`.pur`). Every picture lands at its saved position and scale, with its name. Rotation, text notes and pen strokes are not imported yet. See [Import & Export](import-export.html).

### My PureRef file shows an error, or the images came in as a grid

Kanvaz reads the images in a `.pur` file and, when it can, their saved positions and scale.

- If it cannot read the saved layout, the images still import, arranged in a grid, and Kanvaz tells you so.
- If a long stretch of data in the file is not recognized, Kanvaz skips it and imports the images it can find. Before version 9.8.5, a file like that was refused with error E006, "looks corrupted or uses an unsupported format variant (too many entries to import safely)".
- If a board still will not import, please attach it (or a copy with images you are happy to share) to an [issue](https://github.com/p4inz-code/kanvaz/issues/new) and we will look at it.

## Media and previews

### A video will not play

`.mkv` and `.avi` may fail because of a limitation in Chromium's codecs. Kanvaz tells you that this is the reason instead of a generic error. Convert to MP4 (H.264) or WebM, which always play.

### A `.blend` file shows only a file icon

Blender preview needs a local Blender install; Kanvaz has no `.blend` parser of its own. It looks at the usual install locations and your `PATH`. If yours is elsewhere, choose it in Settings, Plugins and Blender, Choose…. Without Blender, the file becomes a plain file-reference card. (Alternative: export `.glb` from Blender and drop that in.)

### A `.gltf` model looks untextured or incomplete

A `.gltf` that points at external `.bin` or texture files by relative path cannot be fully resolved, because Kanvaz embeds 3D models in the board. Use a self-contained `.gltf` or, better, a `.glb`. `.fbx` is supported on a best-effort basis.

### An `.exr` will not preview

Only NONE and RLE compression are supported. ZIP, PIZ, PXR24, B44 and DWA files are refused with a clear reason rather than shown wrong. Re-save the EXR with a supported compression.

### A PDF shows no text search

PDF cards support scrolling, zooming and page navigation only. There is no text selection or search inside a PDF yet.

### Search misses cards that obviously match

The plain search is exact text. Smart Search (fuzzy, "cars" finds "car") is off by default; turn it on in Settings. See [Command Palette & Smart Search](search-and-commands.html).

## Plugins

### "This plugin needs to be reviewed and approved first"

A plugin never runs until you approve the permissions it asks for. Open Settings, go to Plugins and use its enable control; Kanvaz shows what it wants to do. If a plugin's files changed since you approved it, or a new version asks for more permissions, you are asked again. See [Plugins](plugins.html).

### "Browse Official Plugins" shows nothing or an error

That button fetches a small catalog from GitHub only when you click it, so it needs an internet connection. Kanvaz works fully offline otherwise. You can also install a plugin from its `.zip` (Add a Plugin…).

## Updates

### "Check for updates" just opens a web page

On macOS (unsigned) and the Windows portable build there is no installed copy Kanvaz can replace, so it compares versions and hands you the release page. Download the new file there. The Windows installer and Linux AppImage can update in place.

## Collecting details for a bug report

The Command Palette (`Ctrl+K`) has Export debug info, which copies version and environment details to the clipboard, and Run diagnostics for Map View. Paste the first into your report.

## What the messages mean

Kanvaz tells you what happened, whether your work is safe, and what to do. The code in brackets at the end (for example E005) is only there to help when you ask for support.

| Message | What to do |
|---|---|
| This file is a bit too big to open (E001) | Try a smaller copy, or split the work into two boards. |
| Kanvaz cannot open this kind of file yet (E002) | It opens pictures, GIFs, video, audio, 3D models, PDFs and `.kanvaz` boards. |
| We cannot find this file (E003) | It may have been moved or renamed. Point Kanvaz to it again. |
| The board did not start this time (E004, E009) | Your boards are safe. Restart Kanvaz. |
| Your board is not saved yet (E005) | Your work is still open. Try again, or use Save As to keep a copy somewhere else. |
| This board did not open (E006), This board file looks damaged (E014) | Look for a `.kanvaz.tmp` backup in the same folder. Your other boards are fine. |
| This picture or video will not load (E007) | Try another copy. MP4 (H.264) and WebM play best. |
| There is no room left on the disk (E012) | Free some space, then save again. |
| Another program is using this file (E013) | Close it there, then try again. |
| Kanvaz cannot save in this folder (E015) | Choose another folder. |
| Something unexpected happened (E999) | Your boards are safe. Restart Kanvaz, and if it repeats, copy the debug info from Help and send it to us. |

## Still stuck?

- Open an issue: [github.com/p4inz-code/kanvaz/issues](https://github.com/p4inz-code/kanvaz/issues)
- Or email atharva.patil.cg@gmail.com. Kanvaz is a one-person project, so a clear message with your version and steps is the fastest way to a fix.
- Check [Known limitations](known-limitations.html) for things that are deliberate or not built yet.
