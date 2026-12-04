# Making setup safe and self-reliant

*Status: plan, written 2026-12-04. Some of the safety rules are already code with tests
(see "Already built"). Wiring them into the window, and the rest, is for later. The clean
PC install test stays with the owner.*

## The standard

Setup must never leave a computer worse than it found it, whoever the person is and
whatever goes wrong. In plain terms:

1. It never loses or overwrites anything the person made.
2. It never changes anything it was not asked to change.
3. It never leaves a half-finished mess it cannot explain.
4. It works with no internet, no account, no admin rights by default, and no other
   program installed.
5. It says what is happening in words a person understands, and keeps a small log for
   support.
6. It can be stopped at any moment and the computer is fine.

"Independent" means exactly that: one file, offline, nothing downloaded, nothing sent,
no background service left running.

## Already built (setup/stub, 33 Rust tests, not yet wired into the window)

| Rule | Where |
|---|---|
| The attached installer is hash checked, then reopened read-only and held open, so it cannot be swapped between the check and the run | `payload::extract_locked` (a test proves writes and deletes are refused while it is held) |
| Free space is checked before anything is written, on both the install drive and the temp drive, sharing one budget when they are the same drive | `safety::check_space` |
| "Is Kanvaz running from this folder?" compares whole folder names, so `Kanvaz2` is not `Kanvaz` | `safety::path_is_inside`, `safety::win::app_running_in` |
| Only one setup window at a time | `safety::win::single_instance` |
| A slow install says "Still working" and is never called failed | `safety::stall_label` |
| Old setup work folders of ours, and only ours, can be swept | `safety::stale_work_dirs` |
| A small log that restarts at 256 KB | `safety::log_line` |
| A crashed installer gets a plain message and its code, not a raw number | `args::describe_exit` |
| Install folder rules (no network paths, no Windows folder, no reserved names), a fresh folder is removed after a failure or cancel but an existing install never is | `args::validate_folder`, `app.rs` |

## Found by testing on 2026-12-04, to fix

A live run of the real window against a stand-in installer passed 21 of 29 checks. The 8
that failed split into two real faults and six mistakes in the test itself.

| Result | Cause | Fix |
|---|---|---|
| Temp folder left behind after the window is closed mid-install | The window exits before the worker thread has cleaned up | Wait for the worker (up to 5 seconds) before exiting, and sweep stale folders at the next start |
| `--verify` and `--version` print nothing from a console | The program is a windowed program, so it has no console | Attach to the parent console for these commands, and give them exit codes |
| "Damaged file" test did not detect damage | The test flipped a byte in the stub, not in the attached installer | Test change only |
| `--verify` checks | Same, plus PowerShell cannot capture a windowed program's output | Test change: use exit codes |
| Path with a non-English letter looked wrong | The test read a UTF-8 log as ANSI. The install itself went to the right place | Test change: read as UTF-8 |
| All users into the Windows folder not refused in the window | The test's `ProgramFiles` override did not reach the program. The rule itself is unit tested | Test change: point the per-user folder at `C:\Windows` instead |

## Still to build

Wire into the window (`app.rs`):

- Check free space and "Kanvaz is running here" before anything is written, and show the
  plain messages. Offer Try again once Kanvaz is closed.
- Unpack into a freshly created, randomly named folder (never a name that already exists),
  keep the locked handle open until the installer exits.
- One setup window at a time.
- Write the log, and let "Report on GitHub" include its last lines, with personal paths
  removed (the Doctor already has the redaction code).
- Show "Still working" when progress stalls.
- Validate the `/D=` folder in the silent mode too, and refuse a bad one with an exit code.
- If WebView2 is missing, run the normal installer pages instead of failing (forced in tests
  with an environment switch, so it can be checked without removing WebView2).
- Sweep our stale work folders at start.

On the NSIS side (needs the real installer):

- Never replace the default handler of any file type (already the design; a test on a clean
  PC checks the registry before and after).
- An update must never undo the person's setup choices (built: stored in the install's
  registry key).
- Uninstall: the registered uninstall command opens the Remove window, then runs the real
  uninstaller. It must leave boards and settings alone unless the person ticks the box.

## What would make it hard to beat

- A clean-room check on every release, run by CI on a disposable Windows machine: install,
  check, update over it, uninstall, and compare the registry and disk to the starting
  snapshot. Any difference fails the release.
- A check that the finished setup file passes `--verify` before it is published, and that
  its SHA-256 is in the checksum file.
- Fault injection in the stand-in installer: crash, hang, slow disk, out of space, a
  read-only folder, the folder deleted mid-install. Every one must end with a clear message
  and a clean machine.
- Signing, when there is money for it: it removes the SmartScreen warning, which is the one
  thing no amount of careful code can.
- Submit the first build to Microsoft for a false-positive check before it ships, because a
  small unsigned program that unpacks and runs another one looks suspicious to scanners.

## The owner's clean PC test

On a PC that has never had Kanvaz: take a registry export of `HKCU\Software\Classes` and
`HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall` first. Then:

1. Install with every default. Open Kanvaz. Check Settings, Apps shows one entry.
2. Check no file type other than `.kanvaz` now opens in Kanvaz by default.
3. Install over it again (an update). Nothing the person unticked should come back.
4. Install with Desktop and Start Menu unticked. Check neither shortcut exists.
5. Uninstall, keeping boards. Check the program folder, shortcuts and registry entries are
   gone and the boards folder is untouched. Export the registry again and compare.
6. Cancel half way through an install. Check the folder is gone and the PC is as before.

## Questions for the owner

1. Is a graceful fallback to the plain installer pages acceptable when WebView2 is missing?
   Suggested: yes, it is the safe choice.
2. Should setup refuse to run on Windows 10 older than the version Electron 45 supports?
   Suggested: yes, with a plain message.
