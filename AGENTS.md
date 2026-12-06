# Working on Kanvaz

**First read `P4INZ_RULES.md`. It is the owner's standing work style for every p4inz-code repo, it is managed by the owner and the head developer, and you must follow it strictly. Never edit or remove it.**

## Fast recon

- Run `npm install`, then `npm start`. There is no bundler, so renderer changes are
  live on the next start.
- Before any push: `npm run lint`, then `npm run validate`.
- Current state: 9.9.1 shipped on 2026-12-06 (crop stays put, frame rename, keys 7 and 8, arrow heads, fill colour and opacity, island tool icons, calm error messages, the new About window). 9.9.2 holds the rest of the plan: rotating picture cards (#38), the title bar option (#44), curved arrows (#45), rich text (#41), the radial right-click menu, the Settings redesign and the remaining screens. Designs are in `demo/final-screens`, `demo/radial-menu/final.html` and `demo/design-system`; the build map is `docs/IMPLEMENTATION_SPEC_9.9.1.md`.
- Read `docs/AGENT_GUIDE.md` first, then
  `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`.
- Held work: the UI/UX rework, the settings redesign and the custom installer.
  Do not start them unless the owner asks.
- Hard gate: every keyboard key must be rebindable. Do
  not add another hardcoded key to `src/shortcuts.js`.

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

## Design

Follow `docs/DESIGN_RULES.md` for every screen, graphic and animation. Never use the common template and
generated look (even rounding, pills, glass, glow, gradients, fade-up, hover lift, bounce, shimmer, spinners).
Use the Kanvaz language instead: one sharp corner, tick scales, crop marks, the board grid, the "settle" motion.
Text and its background must pass WCAG AA in every theme, and state is never shown by colour alone.

## Replies posted by an agent

Any reply an agent posts to a GitHub issue, pull request or Discord thread on the owner's behalf must end with this exact last line:

*This is an automated reply written by Claude on behalf of the owner, not by the owner personally. He will read this thread too.*

Contributors are team members: keep the tone casual and friendly.
