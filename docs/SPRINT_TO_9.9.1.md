# One sprint to 9.9.1 official

*2026-12-05. Plan only. Nothing here is built until the owner says "go". Written for 9.9.1. It replaces the
order of work in `RELEASE_9.9.1_PLAN.md` and pulls in `AUDIT_SCREENS_2026-12-05.md`. All designs on the lock
board, the Settings window, Home v3 and the rich text bar are approved.*

## How the day runs

The owner says "go". The work runs in the blocks below without stopping to ask. Each block ends with lint,
validate, a live test in the real app on a scratch profile, a changelog line and a push. A beta goes to the
beta lab at the end of blocks 3, 6 and 8, so Gabriel and Rad can try it early. The owner tests the last beta
and says "official". Only then: merge to `main`, tag `v9.9.1`, wait for CI, check the assets, publish by hand.

Release notes stay short: one line per item, thanks to Rad and Gabriel, 9.9.1 line, contact line with no
phone or WhatsApp.

## Blocks

| # | Block | What is built | Source | Size |
|---|---|---|---|---|
| 1 | Small safe fixes | Readability floor from `DESIGN_RULES.md` (12 px text minimum, `--color-text-3` raised to `#9A9AB8`, a `--field` border token at 3:1, lighter red and amber text tones, buttons that do not inherit dim colours), accessible names on every control (A1), 24 px minimum targets (A4), drop-down option roles (A5), progress name and live status (A6), text under 11 px (A7), sentence-case labels, no tracked caps (T1), em dashes out of visible text (T5), plain boot error (T6), one dialog at a time (L4), update card above the minimap (L5), one shadow token set (U2), setup window picture without fake readouts and a real tagline (I1, I2) | audit | M |
| 2 | Dialog and focus parts | One dialog helper with role, label, focus trap, Escape and focus return, used by the island editor, About, Shortcuts, Doctor and the message boxes. One `:focus-visible` ring for everything (A2, A3) | audit | M |
| 3 | Shapes and arrows | Resize after rotate (counter-rotated handles), separate fill colour, fill opacity (beta issue 4), arrow head size and thickness, head shapes (open, sharp filled triangle, dot, none), then curved arrows with a bend handle (issue 45). **Beta 1.** | issues | L |
| 3b | Frames that earn their place | Fix the rename bug (see below). Wrap the selected cards in a frame in one step. Inline rename on double click. Colour, tint fill, border style (dashed, solid, none), label size and position. Lock a frame. Fit the frame to the cards inside it. Zoom to a frame. Export one frame as a picture. Present frame by frame in Presentation Mode. Frames listed in Layers. | owner, 2026-12-06 | L |
| 3c | Crop keeps the picture in place | Cropping from the left or top moves the picture (issue 46). Cause to confirm: the 9.9.0 "card shrinks to the crop" code changes the card size but never moves the card, so a left or top crop shifts what you see. Fix: shift the card by the amount cut from the left and top, at the same scale, so the kept part stays exactly where it was. Same in "keeps its size" mode. Add width and height boxes to the crop dialog. | issue 46 | S |
| 3d | Island custom tools that do not look stuffed | The four custom tools show text cut to nine letters ("Duplicat.", "Cycle Gr."), which crams the island. Each custom tool gets an icon the person picks, the full name shows in the hint, and extra tools stay behind the dots. | owner, 2026-12-06 | S |
| 3e | Radial right-click menu | A circular menu like Maya and Blender, with eight quick slots and the normal list menu for everything else. Design chosen from `demo/radial-menu` (8 options). Customisable in Settings: which action fills each slot, order, size, flick to pick, radial or list. Shift plus right-click opens the plain list. Full keyboard path (arrows and number keys) and a screen reader name for every slot. | owner, 2026-12-06 | L |
| 3f | Tool number keys 1 to 8 | Add key 8 for Triangle (press again for Diamond, then Star), keep 1 to 7 as they are. Every one is a rebindable action `scratch.tool1` to `scratch.tool8`. The Kanvaz classic preset keeps 1 to 7 only. Update the Shortcuts list and the tool hints. | owner, 2026-12-06 | S |
| 4 | Settings window | The approved full window with the catalogue in `SETTINGS_CUSTOMIZATION_9.9.1.md` (about 49 options in 10 groups, 19 new): rail, summary, foldable groups, search with highlight, live preview, Reset all, "changed" tags, Auto shown for grid and background colour (C1), title bar option Show, Auto-hide, Remove with its buttons moved to the side panel (issue 44), Shortcuts rewritten as one clear list (T4, T8) | design 9 | L |
| 5 | Figma-style handles and rotation | Small square corner marks that are never clipped, invisible 10 px grab strips on the edges with a hover line, marks hide on tiny cards, right cursors, fade in at 120 ms (the unfinished 9.9.0 item 2.1). Then rotate picture and file cards with a handle and an angle box in Properties, Shift snaps to 15 degrees, saved in the board, old Kanvaz reads the card unrotated (issue 38) | issue | M |
| 6 | Keys | The industry default key set plus the "Kanvaz classic" preset and the first-run switch. Every key stays rebindable. **Beta 2.** | plan | M |
| 7 | Rich text | Four steps, each tested alone: styled runs and saving, the floating bar exactly as designed (style list, font list, size box with a draggable name, B I U S, colour, highlight, align, bullets, numbers, checklist, link, clear), lists and checklist, paste and old versions (issue 41) | design 7 | L |
| 8 | Home v3 | Built from the real board list, last board first, a greeting only on the first visit, no equal-card rows, the "New here" strip only before the first board (L1, T2) **Beta 3.** | design Home | L |
| 9 | Look pass | Cards and badges to the one sharp corner and square chips (U1), all icons to Lucide at 1.75 with the notice file updated (U3), type scale 12, 13, 15, 20, 28 (T7), island grouping and overflow behind the dots (L3), `overscroll-behavior` on panels (U4), light-theme accent stays blue and is written in the guide | audit | L |
| 10 | Installer | Dark and light setup window, real size and free space on the form (I3), real tagline, rebuilt through `wrap-setup.ps1` and its 25-check audit | audit | M |
| 11 | Guide, README, screenshots | Every changed screen documented, new screenshots taken from the real app (no video, that comes later), README feature list and build commands, changelog, version bump in `package.json`, lock file and `boards.js` | owner | M |
| 12 | Audit and measure | Rerun the six skills on the real app plus interface-review, emil-design-eng and unslop-ui. Measure real contrast pairs in both themes (C2). Speed baseline on a 200 card board. Every visible word read. Update test beta pair. Results written into `AUDIT_SCREENS_2026-12-05.md` | audit | M |
| 13 | Owner test | The owner's clean install test, fixes, one more beta if anything changed | owner | gate |
| 14 | Official | Merge `beta/9.9.1` to `main`, tag, CI, check assets and the installer audit, publish, reply on every closed issue, short release notes | owner | gate |

## Cut line, if the day runs short

Nothing is dropped silently. The first things to move to 9.9.2 would be, in this order: curved arrows, the dark
installer, the icon swap to Lucide. Everything else is the 9.9.1 promise. If a block fails its live test it is
fixed or held back from the beta, not shipped half done.

## Issues this sprint closes

kanvaz 38 (rotation), 41 (rich text), 44 (title bar), 45 (arrows), beta lab 4 (shape fixes). Each gets a reply
with the automated-reply line and is closed only after Gabriel or the owner has seen the fix.

## Tests added or kept

Native-parts check, layering and PDF checks, contrast test over both themes, the kz-box test in real Electron, a
new check that every control has an accessible name, a rotate-then-resize live test, a save and reopen test for
rich text and rotation, and the installer's 25 checks.

## Risks to know

1. Rich text and Home v3 are the biggest pieces. They are built last in the day so a problem there cannot
   block the smaller fixes.
2. The first 9.9.0 PDF bug showed that a check can pass while a feature is dead. Every block is tested by
   using the feature in the real app, not by the test suite alone.
3. Installer changes rebuild the stub. They run only after the app is stable.

---

# Hardening the plan (added 2026-12-05 evening)

## Already done tonight, so tomorrow starts clean

- Issue 44 auto-hide fixed in code (a plain 250 ms timer, tested live). In the changelog under Unreleased.
- Every open issue has a "planned for 9.9.1" reply: 38, 41, 44, 45 and beta lab 4.
- Audit written, owner answers recorded, designs approved, Settings window preview in `demo/settings-9.9.1`.

## Pre-flight, before block 1 (10 minutes)

1. `git pull`, make sure `beta/9.9.0` equals `main` plus the docs commits. Create `beta/9.9.1` from it and work there, so `main` and the 9.9.0 tag are never touched until the owner says "official".
2. Bump `package.json`, `package-lock.json`, `KanvazBoards.VERSION` and the README build commands to `9.9.1-dev`, then to `9.9.1` in block 11. `npm run validate` checks all four.
3. Start the scratch-profile app with the CDP port and confirm the live test harness works.
4. Re-read `P4INZ_RULES.md`, `DESIGN_RULES.md` and `DESIGN_LOCKED_9.9.0.md`.
5. Check issues once more and reply to anything new before building.

## Acceptance for every block (done means all of these)

Each block is done only when: lint passes, `npm run validate` passes, the feature was used in the real app on a
scratch profile and the result was seen (screenshot or measured value), a changelog line is written in plain
words, and the commit is pushed. A block that fails is fixed or held out of the beta. Nothing is called done
from a passing test alone.

| Block | The live proof that closes it |
|---|---|
| 1 | Tab through the title bar and island: every stop announces a name. Home, Tasks and Settings show no em dash. Setup window picture has no readouts. |
| 2 | Open each dialog with the keyboard, Tab stays inside, Escape closes, focus returns to the button that opened it. Only one dialog is ever open. |
| 3 | Draw a rectangle, rotate it 30 degrees, drag a corner: it resizes. Set fill colour apart from outline, set fill opacity 40 percent, save, reopen, same. Arrow: thick line with a small head, each head shape, then bend a curved arrow, save, reopen, export PNG. |
| 4 | Every row in the new Settings window changes the board at once. Search "zoom" finds both sliders. Reset all returns every default. Title bar Remove hides the bar and its buttons are in the side panel. Shortcuts opens as one list. |
| 5 | Rotate a picture and a PDF card, type 45 in Properties, Shift snaps, save, reopen, export keeps the rotation, undo and redo work. |
| 6 | Fresh profile shows the first-run key choice. Classic preset keeps every old key. Rebind two keys, force a clash, swap works. Test that no key is hardcoded passes. |
| 7 | Step by step: type bold and italic, save, reopen. Floating bar appears over a selection and matches the lock board. Lists and checklist survive Enter and Backspace. Paste from a web page keeps bold and links but drops scripts and styles. Open the saved board in 9.9.0 and see the plain text. |
| 8 | New profile: greeting on first visit only. Second launch: last board first. "Show Home Screen on startup" off means no Home. Every Home number comes from the real board list. |
| 9 | Cards and chips show the one sharp corner in dark and light. All icons are Lucide. Island at 900 px wide still reaches every tool. |
| 10 | Build `Kanvaz-Setup` in light and dark, 25 installer checks pass on CI, real size and free space show on the form, install and uninstall on a clean VM or PC. |
| 11 | Every changed screen has a guide page and a new screenshot from the real app. README lists the real features. Changelog reads cleanly. |
| 12 | The audit table in `AUDIT_SCREENS_2026-12-05.md` is filled with real results. Contrast measured on rendered pairs. Update flow tested on a beta pair. |

## Betas and what Gabriel and Rad try

| Beta | After block | Ask the testers to try |
|---|---|---|
| 9.9.1-beta.1 | 3 | Resize after rotate, fill colour and opacity, arrow heads, curved arrows |
| 9.9.1-beta.2 | 6 | New Settings window, title bar option, picture rotation, the key set and classic preset |
| 9.9.1-beta.3 | 8 | Rich text, Home, and a clean install of the installer |

Each beta post on the issue ends with the automated-reply line and names the exact steps to try.

## Release-day runbook (the owner says "official")

1. `npm run lint` and `npm run validate` on the release commit.
2. `git push origin beta/9.9.1:main`.
3. `git tag v9.9.1 <commit>` then `git push origin v9.9.1`. CI builds all three systems, runs the 25 installer checks and verifies the assets.
4. When CI is green, check: `Kanvaz-Setup-9.9.1.exe`, the classic setup, `latest.yml`, the portable zip, the dmg and the AppImage are all attached.
5. Write the short release notes (one line per item, thanks to Rad and Gabriel, 9.9.1 line, contact line with no phone number). Publish by hand with `gh release edit v9.9.1 --notes-file notes.md --draft=false --latest`.
6. Confirm `draft: false`. Reply on 38, 41, 44, 45 and beta lab 4, then close them. Each reply ends with the automated-reply line.
7. Update the memory file for the project state.

## If something goes wrong

| Problem | Move |
|---|---|
| A block fails its live test | Fix it, or hold that block out of the beta. Never ship it half done. |
| CI fails on the tag | Read the failing job. Do not publish. Fix on the branch, delete the unpublished draft and the tag, retag. This is what happened with 9.9.0 and it worked. |
| A bug is found after publish | Patch as 9.9.2 the same day. Do not edit a published tag. |
| The installer audit fails | The release does not go out. The installer must work. |
| Time runs short | Cut line: curved arrows, dark installer, Lucide swap move to 9.9.2. |

## Measures of success

Zero controls without a name, zero em dashes in visible text, zero fake values in the setup window, all 38
checks in `npm run validate` green, Gabriel and Rad confirm their issues, and the owner's clean install test
passes end to end with no demo data and an installer that works.

## Frame bug and purpose (owner, 2026-12-06)

**Bug:** when you rename a frame, the text you type draws on top of the old label ("sdsdsd" over "Frame"). Cause to confirm: the frame is a text card, and both its name label and the editing field render in the same spot. Fix: one editable label, the field replaces the label while editing, Escape cancels, Enter saves, one undo step. Live proof: rename a frame ten times, empty name, very long name, rename then drag then undo.

**Why frames exist today:** a frame is a labelled dashed box that sits behind other cards and carries the cards inside it when you drag it. That is all it does, and it has no settings, so it is not worth a place on the island yet.

**What makes frames worth having (block 3b):**
- Select cards, press one key, they are wrapped in a frame that fits them.
- Colour and tint so frames can mark stages, like a pipeline lane.
- Lock a frame, fit it to its cards, zoom to it.
- Export one frame as a picture, and present frame by frame.
- All frames listed in Layers so a big board is easy to jump around.

**Live proof:** wrap five cards, recolour, drag the frame and all five follow, export the frame, undo each step, save and reopen, and an old board with plain frames still opens with the same look.

## Crop bug (issue 46, owner already replied)

Crop an image from the left handle to the middle and apply: the image moves. Cropping from the right does not. **Live proof:** crop from each of the four sides and each corner, in both crop modes, on an image and a GIF, on a rotated card, then check the kept part has not moved by even one pixel (compare screenshots), undo and redo, save and reopen, and clear the crop. Add this as a test case in `test/crop-test.js` (position of the kept region before and after). Do not reply on the issue, the owner did.

## Radial right-click menu (owner, 2026-12-06)

The island looked stuffed with cut-off text buttons, and the list right-click menu is long. The owner wants a circular menu with quick buttons plus the normal menu, with customisation. References: Maya marking menus, Blender pie menus, Fusion 360 marking menu, Krita pop-up palette.

Eight designs are drawn in `demo/radial-menu/index.html` (Blender pie, Maya marking menu, two rings, square dial, half fan, tick dial, pie plus list, card centre). The owner picks one, or mixes two. Nothing is built until then.

**Rules for the build:** one sharp corner on tiles, tick scale language, Lucide icons, no glow. A flick of the right button picks a slot without opening a list. The menu never gets cut off by the window edge. A mouse-free way to use it. The old list menu stays and is one setting away. Slots remember per card type (picture, note, frame, shape).

**Live proof:** open it on a picture, a note, a frame and a shape, pick every slot, flick pick, open near each screen edge, use it with the keyboard only, switch to the list menu in Settings and back, change a slot and reopen.

## Polish standard

Every screen is rebuilt to `POLISH_PROGRAMME_9.9.1.md`: SaaS calm, Figma directness, and respect for creative artists. One shared set of parts. A check for controls without a name is added to `npm run validate`.

## Elements and error system (owner, 2026-12-06)

The owner wants the parts inside the boxes finished too, and one error system. Plan and drawings: `FINAL_SCREENS_MASTER_PLAN.md` and `demo/design-system/index.html`.

**Block A, elements:** one parts layer with every element and state, plus a style guide page in the app. **Block B, errors:** rewrite all 16 messages, add levels, one renderer for ten places, the Doctor log, Copy details with the user name removed, tests for every code in `npm run validate`. **Live proof:** trigger every code in the real app, read each aloud, tab through every element.
