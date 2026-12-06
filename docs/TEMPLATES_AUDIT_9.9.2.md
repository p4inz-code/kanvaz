# Templates audit (9.9.2)

Written 2026-12-06 for version 9.9.2. The question: why would someone use our templates, and what stopped them?

## What was wrong

1. Every template was a grid of text headings and note boxes. There were no frames, no places that read as "drop your picture here", and no tasks. It looked like a form, not a board.
2. Headings were in ALL CAPITALS and the text had em dashes and a broken character from an old encoding bug.
3. Nothing said what to do first. A new person had to read every note to guess.
4. The gallery showed only a name and one line. It did not say who a template was for, how hard it was, or how long it took.
5. There was no checklist, so a template gave you structure but no plan. Kanvaz has a Tasks panel and templates ignored it.
6. Whole groups of people had nothing: 3D and Blender artists, storyboarders, illustrators and comic makers, motion designers, freelancers who need client feedback, students and researchers, and video creators.
7. The Home screen showed a handful of templates in a row of big cards, so the best ones were not one click away.

## What changed

1. Every heading is now a labelled frame, so each part of the job is a visible zone with its guide note inside.
2. Every template starts with a Start here note: what the board is for, and three steps.
3. Every template adds a starter checklist (three to six tasks) to the Tasks panel, on top of the tasks you already have.
4. The manifest and the gallery say who it is for, the level and the setup time.
5. Seven new templates cover the missing groups (21 in all).
6. No dashes, no all capitals, valid links between notes, unique ids. `npm run validate` checks all of it (section 5n2l), and `docs/handoff-assets/cdp/templates-live-test.js` loads every template into a real board.
7. The new Home window lists the six most useful templates under New board and opens the full gallery from All templates.

## Still open

- Templates have no preview picture. A real thumbnail needs a generated image per template and a way to keep it in sync, so it is planned, not done.
- The guide notes are in English only.
- Colour cards ship only where a palette matters (film, game art, 3D, motion, comics, and similar).

`tools/build-templates.py` rebuilds the files from the data inside it, so the audit can be repeated.
