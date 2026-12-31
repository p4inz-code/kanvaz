# Working on Kanvaz

**First read `P4INZ_RULES.md`. It is the owner's standing work style for every p4inz-code repo, it is managed by the owner and the head developer, and you must follow it strictly. Never edit or remove it.**

## Rules that never bend

- Read `docs/MISTAKES.md` before starting work, and add to it after every mistake (rule 16).
- Never break any rule in `P4INZ_RULES.md`. Before you build and again before you ship, check the change against every rule in it, one by one. If a request and a rule conflict, stop and tell the owner. The rule wins.
- Say exactly what was checked in the real app and what was not. A fix is not "done" until a live test or a real screenshot shows it.
- Do not push, tag or publish unless the owner said to for that release. A tag build that fails is never published.

## Issue management

- Every open issue gets a reply from an agent within a day of it being seen: what is wrong in plain words, the cause if it is known, what will be done, and at most two questions. Replies promise no dates. They end with the automated-reply line from `P4INZ_RULES.md`.
- Close an issue only when the fix is released, a live test or real screenshot proved it in the running app, and the reply names the version. For anything that depends on feel (smoothness, speed, looks), leave it open until the reporter confirms.
- Do not close on a guess. If a fix is built but not tested, say so on the issue and keep it open.
- A request that changes how something looks or works gets a preview in `demo/` and the owner's go before it is built.
- When a reporter answers a question, the next reply says what changed because of the answer.
- The release notes and the issue reply say the same thing. Link the release in the reply.
- After a release, read the issue list again. A comment on a closed issue gets an answer too.
- `.github/workflows/issue-care.yml` keeps this visible: new issues get `needs-reply`, the maintainer account's answer clears it, a day without one adds `overdue-reply`, and a completed close without the `verified` label gets `check-verification`. Add `verified` by hand after the live test. The workflow only changes labels. It never comments, closes or reopens.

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

Tag pushes (`vX.Y.Z`) run `.github/workflows/build.yml`, which validates, creates a draft release from the matching `## [X.Y.Z] — DATE — SUMMARY` CHANGELOG heading, then uploads installers. The draft is published by hand after the builds pass. `.github/workflows/badge.yml` refreshes the README downloads badge every day and when a release is published.

## Design

Follow `docs/DESIGN_RULES.md` for every screen, graphic and animation. Never use the common template and
generated look (even rounding, pills, glass, glow, gradients, fade-up, hover lift, bounce, shimmer, spinners).
Use the Kanvaz language instead: one sharp corner, tick scales, crop marks, the board grid, the "settle" motion.
Text and its background must pass WCAG AA in every theme, and state is never shown by colour alone.

## Replies posted by an agent

Any reply an agent posts to a GitHub issue, pull request or Discord thread on the owner's behalf must end with this exact last line:

*This is an automated reply written by Claude on behalf of the owner, not by the owner personally. He will read this thread too.*

Contributors are team members: keep the tone casual and friendly.
