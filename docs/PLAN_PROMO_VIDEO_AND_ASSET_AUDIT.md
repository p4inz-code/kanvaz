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

## 8. Asset audit (done 2026-12-07)

Every screenshot, GIF and social image was retaken or rebuilt from the running app, with the owner's own pictures. Nothing in the repo shows an older interface now, except the two items below.

| Asset | State |
|---|---|
| README banner `assets/readme/wall.jpg`, share image `assets/banner.png` | New, zoomed, from real shots (`tools/make-banner.py`) |
| README and site screenshots `assets/screenshot-*-v9.9.2.png` and `-v9.9.3.png` | New: showcase dark and light, home, map view, task tracker, scratch board, annotate, export, cards, layers |
| Home slideshow `assets/home/s1` to `s4.jpg` | New |
| Guide images `docs/guide/assets` | All retaken except the two below (`tools/place-shots.py`) |
| `assets/gif-card-creation-v9.9.3.gif` | New, cut from the promo |
| `assets/marketing/linkedin-*-v9.9.3.png` (hero, 4K hero, five carousel slides) | New (`tools/make-marketing.py`) |
| Promo video | 45 seconds, 1080p, no sound. On the v9.9.3 release as `kanvaz-promo-16x9.mp4`, with an 8 second loop in the guide |
| Old v7.x and v9.6.0 screenshots, the old GIF and the old LinkedIn set | Deleted, and every link to them was repointed first |
| `docs/guide/assets/moodlock-parked.png` | Still the old interface. The small parked window is an operating system window, so the capture script cannot take it. Retake by hand |
| `assets/mini/*` and Mini guide images | Kanvaz Mini 0.2.0, still true |

How to redo all of it: `docs/handoff-assets/cdp/capture-guide-shots.js`, `capture-old-screens.js`, `capture-banner-shots.js` and `capture-promo.js` against a scratch profile, then `tools/place-shots.py`, `tools/make-banner.py` and `tools/make-marketing.py`.

## 9. Revision 2 (2026-12-07, after the first cut)

The first cut exists: 45 seconds, 1080p, no sound, recorded from the running app. It is on the 9.9.3 release. A visual preview of it and of what version 2 adds is in `demo/promo-plan/index.html`.

What the first cut got right: real footage only, one clean look, captions that wipe on, a cursor that follows the real pointer.

What version 2 changes:

1. Three lengths from the same footage: a 15 second loop, a 30 second promo and the 45 second tour.
2. Two new scenes: a PureRef board importing with every picture in place, and High contrast flipping on.
3. The Tab scene is redone so the panels slide away instead of cutting.
4. A 9:16 cut where the crop follows the pointer, so the card, the wheel and the text bar each fill the frame.
5. Sound: one quiet bed and a soft click on each real click. Needs the owner's music choice.
6. Bigger interface in frame. The first cut records at about 1.9 times scale, version 2 goes to 2.4 for the close shots.

Open items that need the owner:

- A PureRef board made from the owner's own pictures. The scene cannot use a stock file.
- The music choice, or silence.
- Whether the vertical cut is part of this round.

## 10. Tools and skills

Nothing needs installing. The pipeline uses what is already on this machine:

| Need | Tool |
|---|---|
| Recording the real app | `docs/handoff-assets/cdp/capture-promo.js` (Chrome DevTools screencast, real mouse and keyboard events) |
| Cutting, resizing, GIF, WebM, poster | ffmpeg, already installed |
| Titles and finishing, if wanted | Adobe After Effects 2026, already installed |
| Planning and reviewing the motion | The motion skills already enabled here: `motion-reel`, `better-motion`, `choreograph`, `animation-vocabulary`, `reduced-motion` |
| Cutting and timing ideas | `ai-video-editor:video-editing` |

The skill catalog search for motion graphics and video turned up nothing new to add.

## 11. Order of work

1. Owner picks the music and gives the PureRef board.
2. Record the two new scenes and redo Tab.
3. Cut the 15, 30 and 45 second versions, then the vertical one.
4. Put the loop on the site, the 30 second cut on the README, and keep the 45 second tour on the release.

## 12. Questions for the owner

1. Music: your own track, or silence with clicks only?
2. Is the vertical cut part of this round?
3. After Effects for finishing, or keep everything in the scripted pipeline?
