# Mistakes and the checks that stop them

Rule 16 of `P4INZ_RULES.md`: every mistake gets its real cause fixed, a check that would have caught it, and a line here. Read this file before starting work. Newest first.

## 2026-12-23, 9.9.18

- Dropping many files added only one, on Windows, since 9.0.0. `paths.filter(isLocalAbsolutePath)` passed the list position as the platform argument. No test dropped more than one file. The function now ignores a non-text platform, `path-guard-test` filters a list with it, and `multi-drop-live-test` drags and pastes 60 pictures.

- The drawing style bar had run off narrower windows since 9.9.15. Tests checked that the new fields worked, not that the bar fit. `bindings-arrows-live-test` now checks the bar is inside the window.
- A synthetic mousedown passed the clash question test while a real click wiped the question, because no click event followed the fake press. Tests of anything that listens for a click use real input events (`Input.dispatchMouseEvent`).
- The capture box accepted a plain left click as a gesture, which would have taken over the board. It is refused and tested.

## 2026-12-22, new pages (9.9.16 and 9.9.17)

- The 9.9.17 tag failed CI at `npm audit --audit-level=high`: a new advisory for the plist reader landed between two releases, and my local gate did not run the audit. The fix is an `overrides` entry for plist. The gate before a tag now includes `npm audit --audit-level=high`.
- The macOS build was cancelled four times by the runner queue (no runner ever picked it up). It is rerun with `gh run rerun <id> --failed` until it passes. Nothing is published before all 19 assets are there.

- Template pictures went blank after you picked a card. Picking re-draws the grid, and the cached picture code ran before the new thumbnail was in the page, so it skipped it. Only a real screenshot showed it. Check now: `templates-page-live-test` counts pictures and card counts again after a pick, and every new screen gets its screenshot read before release.
- The filter bar was squashed under the ruler. The page is a column and its children shrank to fit. Every bar and footer in a window column is `flex: none`. The screenshot caught it, the DOM tests did not.
- The main button text was dark on a dark accent in light high contrast. The colour was worked out before the window was in the page, so the theme's accent could not be read. It is now set after the window is attached, and each new page test measures the button contrast in all four themes.
- Escape closed a window instead of the question open above it. The window listened first. The three new windows now leave Escape alone while a question is open, and `boards-page-live-test` presses Escape over a question.

## 2026-12-13 to 2026-12-20

- A version tag was pushed after a failed lint, because the commit, tag and push were chained without a gate. CI stopped at validate and nothing shipped. Every release command now sits inside `if lint passes and validate passes`.
- The draft release kept stale notes after the tag was moved. After moving a tag, the draft notes are replaced from the CHANGELOG with `gh release edit --notes-file`.
- Live suites failed on a profile that earlier suites had used (leftover dialogs and settings). Each suite runs on its own fresh `--user-data-dir`.
- The menu audit reported "no effect" for Rename on picture cards. The audit was wrong: the name box swaps in place. A finding from an audit is checked by hand before it is called a bug.
