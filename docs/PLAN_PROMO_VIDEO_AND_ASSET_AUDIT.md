# Promo and demo video plan, and the asset audit

Written 2026-12-07 for the owner. This is a plan. Nothing here is built yet. Unanswered questions are listed at the end so nobody guesses.

## 1. What the video is for

Two films from the same footage.

- **Promo, 45 seconds, 16:9 and 9:16.** For the README, the site, Discord and social. One idea: your references, connected, on your machine.
- **Demo, about 2 minutes, 16:9.** For the guide and the release page. It walks through a real job: start from a template, drop pictures, link notes, rotate, annotate, export. No voice needed, short on-screen lines.

Who watches: VFX, 3D and concept artists who already use PureRef, Miro or a folder of screenshots. They have seen every reference tool video. They will leave if it looks like a template.

## 2. Look and motion (docs/DESIGN_RULES.md applies)

- One sharp corner, hairlines, tick scales, crop marks and the board grid. No glass, glow, gradients, pills, bounce, shimmer or spinners.
- The motion is the "settle": things arrive with a short ease-out and stop. Nothing floats, nothing loops for decoration.
- Colour comes from the app's own purple and the artist's pictures. The pictures are the show, so the frame stays dark and quiet.
- Type: the app's own interface font for UI lines, the mono face for numbers and keys. Short lines, plain words, no slogans.
- Real footage only. Every shot is the running app, scripted. No mock screens, no stock footage, no placeholder pictures. Pictures come from the owner's folder (`F:\converter AI\New`) or other pictures the owner approves.

## 3. How the footage is made

The app already has a scripted test harness (`docs/handoff-assets/cdp/run.js`) that can drive it with real mouse and keyboard events and take screenshots. The same harness records the video.

1. A capture script per scene sets a clean profile, loads a board, then moves the pointer with human timing (eased paths, small pauses) and records the window with Chrome DevTools screencast at 60 fps, or frame by frame with `Page.captureScreenshot` for exact timing.
2. Window size is fixed at 1920 x 1080 at 100 percent scale, plus a 1080 x 1920 crop pass for vertical.
3. Frames go to an image sequence. Editing and titles happen in After Effects (installed on the owner's machine) or, if the owner prefers code, Remotion. Either way the project file lives in `docs/promo/`, the renders do not (they go to Releases or the site, not the repo).
4. Zooms and callouts are added in the edit, never in the app, so the app footage stays honest.

## 4. Promo storyboard (45 s)

| Time | Shot | On screen text |
|---|---|---|
| 0 to 4 s | An empty board, grid only. Six pictures land one by one with the settle. | Your references. |
| 4 to 9 s | Pictures link with lines in Map View. | Connected. |
| 9 to 15 s | Right-click wheel opens on a picture, pick Rotate, drag from the corner, Shift snaps. | Rotate from the corner. |
| 15 to 21 s | Double-click a word in a note, the bar appears, bold, a list. | Rich notes, no Markdown. |
| 21 to 28 s | A PureRef board is dropped on. The pictures spread out at their old places, a GIF keeps moving. | Bring your PureRef boards. |
| 28 to 34 s | Tab hides everything, the board fills the window. High contrast flips on and off. | Quiet when you want it. |
| 34 to 40 s | Home window, templates, a template opens with its checklist. | 21 starting points. |
| 40 to 45 s | Logo, name, the download line. | Free. Open source. Offline. |

## 5. Demo outline (about 2 min)

1. Install and first open (Home window).
2. Start from the Filmmaking template.
3. Drop pictures, a video and a PSD. Show the previews.
4. Crop, rotate, resize with number drag.
5. Notes, rich text, checklist in Tasks, task corner on the board.
6. Map View, link two cards.
7. Annotate and export.
8. Settings: right-click wheel, shortcuts, high contrast.
9. Where to find the guide and Discord.

## 6. Sound

- Music: a short original bed or a track the owner has the rights to. Nothing from a stock library that needs attribution on screen. The owner decides.
- Interface sounds: none from the app. Add a few quiet clicks in the edit, matched to real clicks.

## 7. Deliverables and where they go

| File | Use |
|---|---|
| `kanvaz-promo-16x9.mp4` and `-9x16.mp4` | README link, site hero, social |
| `kanvaz-promo-loop.webm`, 8 s, no sound | Top of the site |
| `kanvaz-demo.mp4` | Guide front page, release page |
| `kanvaz-poster.jpg` | Video poster and share image |
| `docs/promo/` | The scripts, the edit project and the shot list |

## 8. Asset audit

What is in the repo, what is stale, and what to do. Dates are the last commit that touched the file.

| Asset | Last changed | State | Action |
|---|---|---|---|
| `assets/readme/wall.jpg` | 2026-12-07 | New zoomed banner from real shots | Done |
| `assets/banner.png` | 2026-12-07 | New, used as the share image | Done |
| `assets/screenshot-*-v9.9.2.png` (showcase dark and light, home, map view, task tracker) | 2026-12-07 | New | Done |
| `assets/home/s1` to `s4.jpg` | 2026-12-07 | New Home slideshow | Done |
| `docs/guide/assets` board-view, command-palette, home, layers-panel, map-view, properties-panel, settings, settings-window, shortcuts, showcase, task-tracker | 2026-12-07 | New | Done |
| `docs/guide/assets/about.png` | 2026-12-06 | About window from 9.9.1 | Recheck after the video pass |
| `assets/screenshot-scratchboard-v9.6.0.png`, `screenshot-sidepanel-annotate-v9.6.0.png`, `screenshot-export-v9.6.0.png` | 2026-09-28 | Old interface, still linked from the README | Retake: Scratch Board, Annotate, Export |
| `docs/guide/assets/annotate.png`, `export.png`, `scratch-board.png`, `profiles.png` | 2026-09-29 to 2026-11-05 | Old interface | Retake |
| `docs/guide/assets/moodlock-*.png` (4 files) | 2026-11-05 | Old interface | Retake |
| `assets/marketing/linkedin-*-v9.6.0.png` (7 files) | 2026-09-28 | Old interface and a 9.6.0 label | Rebuild from the new footage, or remove |
| `assets/gif-card-creation-v9.6.0.gif` | 2026-09-28 | Old interface | Replace with a cut from the promo |
| `assets/screenshot-*-v7.*.png` (6 files) | 2026-09-13 to 2026-09-15 | Ancient. Check that nothing links them, then delete | Delete |
| `assets/mini/*` and `docs/guide/assets/mini-*.png` | 2026-10-29 | Kanvaz Mini 0.2.0, still true | Keep |
| `assets/icons`, `assets/installer-sidebar.bmp` | older | App icon and installer art, still in use | Keep |
| `demo/*` | mixed | Design previews and prototypes, not shipped | Keep, not part of the audit |
| Site (`docs/index.html`) | 2026-12-06 | Uses `showcase-dark.png`, now new | Add the promo loop when it exists |

Checks to run when the video is done:

- Search the repo for every `.png`, `.jpg`, `.gif` and `.webp`, and list the ones nothing links to.
- Confirm no image in the README or guide shows a version label older than the release it ships with.
- Confirm every screenshot shows only pictures the project may show in public.

## 9. Order of work

1. Owner answers the questions below.
2. Retake the old screenshots (one capture run, same harness).
3. Write the capture scripts for the promo scenes and check each one on screen.
4. Cut the promo, review, then the demo.
5. Replace the LinkedIn images and the GIF, delete the dead files, update the README and the site.

## 10. Questions for the owner

1. Music: your own track, or silence with clicks only?
2. Which pictures may appear in public footage? The folder in `F:\converter AI\New` is the default.
3. After Effects or Remotion for the edit?
4. Should the 9:16 cut be part of the first round, or follow later?
5. Is there a voice-over, or on-screen text only?
