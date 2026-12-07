# Plan: 9.9.8 patch, docs and picture clean-up

Written 2026-12-07 after the asset audit. This patch has no app changes. It brings every picture and every line of guide text up to 9.9.7. Nothing here ships until the owner says go.

## What the audit found

- The README walkthrough GIF showed the old UI. It was replaced on 2026-12-07 (docs only, no release).
- The README, the Features page and the Roadmap had old counts and versions. Fixed the same day.
- Items below are still open.

## Questions this patch must answer

| Question | Reference | Plan |
|---|---|---|
| Does every guide page say which version it was last checked against? | `docs/guide/index.md` says each page does. Only the home page does. | Read each page against 9.9.7, fix the prose I touch, add "Checked against 9.9.7" at the foot. |
| Is the MoodLock "parked" picture current? | `docs/guide/assets/moodlock-parked.png`, from 2026-11-05 | Recapture from the running app with the CDP script, same size as its siblings. |
| Are the Kanvaz Mini pictures current? | `assets/mini/*` and `docs/guide/assets/mini-*`, from 2026-10-29 | Check against the current Mini build in `F:\OBL\KanvazMini`. Recapture only the ones that differ. Mini is a separate app, so no Kanvaz release is tied to this. |
| How many templates have typed connections? | Features page now says "most" | Count them from `src/` and write the real number. |
| Is "Select, move and delete one annotation stroke" still open? | README Roadmap | Test it in the app. Remove the line if it works. |
| Are the old pictures in `assets/` used anywhere? | v9.6.0 and v7.x screenshots, LinkedIn carousel, `hero.jpg`, two old GIFs. No file references them. | Delete them in their own commit so they can be restored from git. |
| Does the landing page match the README? | `docs/index.html` | Reread it, check the tour button, the download links and the version text. |

## Order of work

1. Recapture the pictures that are old (MoodLock first).
2. Guide pass, page by page, with the version stamp.
3. Count and test the two uncertain claims, then fix the text.
4. Delete the unused old pictures.
5. `npm run lint`, `npm run validate`, then the version bump to 9.9.8 in `package.json`, `package-lock.json`, `src/boards.js` and the README build lines.
6. CHANGELOG entry, tag, wait for the build, check the asset count, publish by hand.

## Not in this patch

The Story and promo videos. The owner dropped that idea. Their render edits stay uncommitted.
