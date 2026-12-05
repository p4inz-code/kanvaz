---
title: "Kanvaz Doctor"
layout: default
description: "The Kanvaz Doctor checks your install, settings and recovery files, and repairs the two things that are safe to repair."
---

# Kanvaz Doctor

*Written for Kanvaz 9.9.0.*

The Doctor looks at this install and tells you in plain words what is fine and what is not. It reads first. It only changes something when you press a repair button, and it never sends anything anywhere.

## How to open it

- Press `Ctrl+K` and type "doctor".
- Settings, Advanced, Support, Open.
- The `?` button next to your profile, then Kanvaz Doctor.
- The Home Screen, the Kanvaz Doctor button.
- On Windows, the Start Menu entry "Kanvaz Doctor", which starts Kanvaz straight into the Doctor. Use it when a board will not load. It is the same as running `Kanvaz.exe --doctor`.

## What it checks

| Check | What it looks at |
|---|---|
| Install files | That the program files are all there (installed copies on Windows only) |
| Settings file | That your settings file can be read |
| Boards folder | That Kanvaz can write to it |
| Autosave and recovery | Old temp files that are safe to remove, and whether an autosave is waiting |
| "Open with" entries | How many kinds of file are registered for the Open with menu (Windows) |
| Graphics | Whether hardware acceleration is on |
| Free disk space | Whether there is room to save and update |

## What it can repair

- **Clean up** removes recovery temp files older than two weeks. It never touches your autosave, and never goes outside the recovery folder.
- **Reset settings** saves a copy of your settings file next to it, then removes it so Kanvaz starts with the defaults. Restart Kanvaz afterwards. Your boards are not touched.

Boards are never changed by the Doctor.

## When something is wrong

Press **Copy report** to get a short text you can paste into an email or a message, or **Report on GitHub** to open a new issue with the report already in it. You review and press Submit yourself. Personal paths, like your user name in a folder path, are removed from the report.

## Related

- [Troubleshooting](troubleshooting.html)
- [Settings](settings.html)
- [Installation and updates](installation.html)
