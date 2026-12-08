# Plan for when the owner is back

Written 2026-12-08. Nothing here has started unless it says so.

## First, in this order

1. Publish the 9.9.9 draft. The build passed and the draft has all 19 files. It fixes dragging the font size number (#51) and adds New text to the empty-board wheel. After it is public, tell Gabriel on #51 that it is out.
2. Upload `assets/readme/social-preview.png` in Settings, Social preview, so links to the repo show a proper card.
3. Look at the live README once: the three buttons on one line, the tags, the clip, the folded sections.

## Then

| Item | What it is | Notes |
|---|---|---|
| Hover effects on the site | Buttons lift, tags swing, the wire lights up, on `p4inz-code.github.io/kanvaz` only. GitHub never passes hover to a README image. | Preview page in `demo/` first, then your go. About 25 minutes. |
| Guide check | About 20 guide pages still say "Verified against 9.8.8". Only links, images and shortcuts were scanned. | Read each page against 9.9.9, fix the prose, change the stamp. |
| Dependabot #53 and #54 | puppeteer-core 26 and Electron 45. | Electron 45 needs a full test pass before merging. |
| PureRef (#48) | Rotation, text notes and pen strokes do not import. Waiting for the reporter to try 9.9.2. | Nothing to do until they answer or send a file. |
| Roadmap | First-run "Set up your profile" screen and a profile picker on the start screen, font preview. | Both still unbuilt. Check the radial menu text slot for custom wheels while there. |
| Welcome discussion | A short pinned post for new visitors. | Needs your wording. GitHub cannot pin it for us. |

## Dropped

The Story and promo videos. The render edits in `tools/promo/` are not committed.

## Held until you ask

The settings behaviour suite rerun, the custom installer rebuild, and the Mini screenshot refresh after the next Mini release.
