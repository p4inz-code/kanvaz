# Working on Kanvaz

## Code

- `src/` is ES5: `var` only, no arrow functions, no `const`/`let`. Loops are plain `for`.
- Run `npm run lint` and `npm run validate` before any push. Both must pass, with the three known theme-creator colour warnings as the only allowed lint noise.
- Every user-visible change gets a `CHANGELOG.md` entry. Version lives in `package.json`, `package-lock.json` and `KanvazBoards.VERSION` (`src/boards.js`), and the README build commands.
- Never commit `upi-qr.jpeg` or `download.jpe`.
- Builds are Electron only. There is no bundler, so a change is live on the next `npm start`.

## Writing

Every word that ships to a user goes through the humanizer rules before it lands: README, CHANGELOG, `docs/guide/` pages, release notes, in-app copy, and the plan documents in `docs/`.

That means:

- No em dashes. Use a comma, a full stop, a colon, or brackets.
- No stock AI words: delve, crucial, seamless, robust, leverage, elevate, vibrant, testament, underscore, pivotal, landscape (as a metaphor), showcase.
- No "not just X, but Y", no forced groups of three, no "it's worth noting", no "let's dive in".
- No bold mini-headings in bullet lists. Write the point as a sentence.
- Plain verbs: "is", "has", "does" instead of "serves as", "boasts", "features".
- Short sentences are fine. Uneven rhythm is fine. Sounding like a person is the goal, not sounding polished.

When editing existing guide pages, fix the prose you touch. Do not rewrite a page just because it is old.

## Planning

Plan work as a Q&A, not a feature list: name the decisions a release must
support and the reference behind each one. The method is the project skill in
`.agents/skills/reference-engineering/SKILL.md`, built on the owner's
`reference-engineering` and `3d-ref-skills` repositories (MIT, cite the framework
when it shapes a decision). Write governing rules into `docs/` before code, and
keep unanswered questions visible in the Q&A instead of guessing.

## Releases

Tag pushes (`vX.Y.Z`) run `.github/workflows/build.yml`, which validates, creates a draft release from the matching `## [X.Y.Z] — DATE — SUMMARY` CHANGELOG heading, then uploads installers. The draft is published by hand after the builds pass.
