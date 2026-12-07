# Kanvaz promo: cinematography plan (final, after audit)

Written 2026-12-07. This replaces section 9 of `docs/PLAN_PROMO_VIDEO_AND_ASSET_AUDIT.md`. The goal is simple: more downloads and more people trying Kanvaz, from a film that looks like a studio made it by hand.

## 1. Who it is for and what they must do

People who keep references: VFX, 3D, concept and motion artists. Many use PureRef, a folder of screenshots, or browser tabs. They watch with the sound off on a phone, or with it on in a studio.

What they must do after watching: click Download. Second choice: star the repo. Third: join the Discord.

## 2. The one idea

**All your references. One board. Yours.** Every shot proves one of four things: it collects everything, it is fast to work in, it takes your PureRef boards, and it is free and stays on your machine.

## 3. Audit of the first cut, and what changes

| Problem in cut 1 | Fix |
|---|---|
| Looks like a screen recording with a caption box. No camera. | Record clean plates in high resolution, then move a virtual camera over them: eased pushes, pans and holds. |
| Captions are the only design. | A real motion system: kicker, headline, leader-line callouts that point at the real control, hairline wipes between scenes. |
| Cuts fall anywhere. | Every cut lands on a kick of the music. Pictures land on beats. |
| The first seconds explain nothing. | A two second hook: the board fills on the beat under "All your references." then "One board." |
| No reason to download. | Explicit proof shots (PureRef import, free and offline) and a closing line with the three systems and the link. |
| No sound design. | Music, a soft click on every real click, a low whoosh on each wipe, a riser into the end card. |
| One length and shape. | 45 s tour, 30 s promo, 15 s loop, and a 9:16 cut of the 30 s that follows the action. |
| Cursor missing, pointer movement invisible. | The cursor is drawn from the logged pointer track, with a crop-mark tick that closes on each click. |
| Colour comes from nowhere. | Palette from the app and from the pictures: ink `#0b0b10`, panel `#14131c`, hairline `#433d68`, accent `#a495ff`. |

Rules checked against `docs/DESIGN_RULES.md`: one sharp corner, hairlines, tick marks, crop marks and the board grid. No glass, glow, gradients, pills, bounce, shimmer, fade-up or spinners. The only easing is the settle: a fast start and a soft stop.

## 4. Sound

- Music: **Minimal Techno 01** by Alejandro Magaña (A. M.), from Mixkit, under the Mixkit Stock Music Free License (commercial use, online video, ads and social allowed, no attribution needed). 128 BPM, measured from the file. Credit and licence are kept in `docs/promo/MUSIC_CREDITS.md`. The audio file itself is not committed.
- The songs in `F:\New data 2024\RAW MATERIAL\AUDIOS` are commercial releases. They are not used, because a public promo with them would be taken down or claimed.
- Interface sounds are made in code: a soft click, a filtered whoosh, a riser and a low hit. All original.
- Loudness: normalised to about -14 LUFS, true peak under -1 dB.

## 5. Timing grid

128 BPM. One beat is 0.46875 s. One bar is 1.875 s. The 45 second tour is exactly 24 bars. The music is cut so that the first kick of the file lands on frame zero, so every wipe and every picture landing sits on a kick.

## 6. Shot list, 45 second tour

| # | Bars | Time | What the camera sees | On-screen design |
|---|---|---|---|---|
| 1 | 1 to 2 | 0 to 3.7 s | Wide on an empty board. Eight pictures land on eight beats. Slow push in. | Kicker `COLLECT`. Headline wipes: **All your references.** then **One board.** |
| 2 | 3 to 4 | 3.7 to 7.4 | Push to a picture. Right-click and hold, the wheel opens, pointer sweeps two slots. | Leader line to the wheel: **Right-click wheel.** Sub: every slot is yours to change. |
| 3 | 5 to 6 | 7.4 to 11.1 | Camera follows the pointer to a corner. The card turns, Shift snaps. | Leader to the corner: **Rotate from any corner.** Small readout of the angle. |
| 4 | 7 to 8 | 11.1 to 14.8 | A note. Text types in. A word is double-clicked and the bar appears. | **Rich text. Nothing to learn.** |
| 5 | 9 to 10 | 14.8 to 18.5 | Click Map. Cards become a graph, lines draw between them. | **Link cards in Map View.** |
| 6 | 11 to 14 | 18.5 to 25.8 | The `.pur` file from the owner is dropped. The pictures land where they were on the PureRef board. Camera pulls wide, then pushes to one. | **Coming from PureRef?** then **Import your boards. Pictures stay in place.** |
| 7 | 15 to 18 | 25.8 to 33.2 | Four one-bar shots: Tab hides every panel, High contrast on, Light theme, back to dark. | One word per bar: **Focus. Contrast. Light. Yours.** |
| 8 | 19 to 20 | 33.2 to 36.9 | Home window: templates, recent boards. A template opens with its checklist. | **21 starting points.** |
| 9 | 21 to 24 | 36.9 to 44.3 | End card on the grid. Logo settles. | **Free. Open source. Offline.** Windows, macOS, Linux. `github.com/p4inz-code/kanvaz`. Line: Made by Atharva Patil, P4inz Interactive Labs. |

## 7. Cut-downs

- **30 s promo (README, LinkedIn, release page):** shots 1, 2, 3, 4, 6, 9 with shorter holds.
- **15 s loop (site, Discord, X):** shot 1, the rotate half of 3, the PureRef drop from 6, and a two second end line.
- **9:16, 30 s (Reels, Shorts, TikTok):** the same edit, with the camera following the pointer so the card, the wheel, the text bar and the import each fill the frame. Captions move to the lower third.

## 8. Camera and motion rules

- The virtual camera moves only with the settle curve. Pushes are 1.00 to 1.35, holds drift 1.00 to 1.03.
- Never cut during a camera move. Cut on the kick, move the camera in the bar after.
- Wipes are a single hairline sweeping across, 6 frames, never a fade.
- Callouts: a leader line with a tick at the end pointing at the real control, a mono kicker and one line of text. They draw on, hold for two beats, then retract.
- Text is set on the 8 px grid. Display face is Segoe UI Semibold, kickers are Consolas, tracked wide, upper case.
- Captions are burned in for sound-off viewers. A matching `.srt` is exported.

## 9. Truth rules

Every claim on screen must be true in the shipped app. Checked:

- "Right-click wheel", "Rotate from any corner, Shift snaps to 15 degrees", "Rich text", "Map View", "21 starting points", Tab hides panels, High contrast, Light theme: all in 9.9.x.
- PureRef: pictures, their names and their places import. Rotation, text notes and pen strokes do not yet. The film says "pictures stay in place", nothing more.
- "Free, open source, offline": MIT licence, no account, boards are files.
- No competitor logos. PureRef is named in plain text only.

## 10. Pictures

- Pictures in the board shots are the owner's own, from `F:\converter AI\New`.
- The PureRef scene uses the owner's own `for promo.pur` at the repo root: four brand pictures. It is not committed, it is listed in `.gitignore`.

## 10b. Status

Built and rendered on 2026-12-07 after the research in `RESEARCH.md`. The focus moved to Instagram Stories and LinkedIn posts. The cuts are `tour45`, `promo30`, `loop15`, `story1` and `story2` in `tools/promo/render.py`.

## 11. Deliverables

| File | Where |
|---|---|
| `kanvaz-tour-16x9-45s.mp4` | Release page, guide, YouTube |
| `kanvaz-promo-16x9-30s.mp4` | README, LinkedIn |
| `kanvaz-loop-16x9-15s.mp4` and `.webm` | Site top, Discord, X |
| `kanvaz-promo-9x16-30s.mp4` | Reels, Shorts, TikTok |
| `kanvaz-promo.srt` | Captions |
| `kanvaz-poster.jpg`, `kanvaz-thumb-1280x720.jpg` | Poster, YouTube thumbnail |
| `docs/promo/COPY.md` | Title, description, chapters, hashtags for each platform |

## 12. How it is made

1. `docs/handoff-assets/cdp/capture-plates.js` records clean plates at 2400 x 1350 from the real app, with a log of every pointer move, click and key, and the on-screen rectangle of each control.
2. `tools/promo/render.py` is the compositor: virtual camera over the plates, cursor from the log, callouts, wipes, captions, one frame at a time with real easing.
3. `tools/promo/audio.py` makes the sound design and mixes it with the music.
4. ffmpeg encodes every cut.
5. Each cut is checked frame by frame on a contact sheet before it is kept.

## 13. Second audit, before building

- Is the hook in the first two seconds? Yes, shot 1.
- Is the download reason on screen before 40 s? Yes: PureRef import at 18 s, "Free. Open source. Offline." at 37 s, plus a lower-third "Free" at 30 s in the 30 s cut.
- Does anything read as generated? Risks: stock easing, centered symmetrical text, glowing gradients. Avoided: asymmetric left-aligned type, hairlines and ticks, settle easing, real footage, original sound.
- Is it accessible? Captions burned in and as `.srt`, text contrast checked against the board at 4.5:1 or better, no flashing faster than 3 per second (the High contrast flip is one flip, not a strobe).
- Rights: music licence checked, pictures are the owner's, no third-party logos.
- Size: the 45 s tour stays under 25 MB so it can sit on the release page.
