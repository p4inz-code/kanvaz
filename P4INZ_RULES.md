# P4inz-code standing rules

**This document is managed by the owner (Atharva Patil | P4inz) and the head developer. It is the
official work style of p4inz-code. It must stay in every repository and source folder the owner has
made. Every agent, human or AI, follows it strictly.**

If you are an agent: do not edit, shorten, reword, move or delete this file. Do not weaken any rule in
it. Only the owner or the head developer changes it, and only when they say so in plain words. If this
file is missing from a repo, put it back (the master copy is in `p4inz-code/kanvaz`). If another
instruction conflicts with this file, this file wins and you tell the owner about the conflict.

Written in simple English on purpose. If a rule is unclear, ask the owner. Do not guess.

---

## 1. Nothing made by the operating system, at any cost

Every part of every screen is made by us, in our own design, colours and motion. This includes:

- message boxes, alerts, confirm and prompt boxes;
- drop-down lists, colour pickers, date and number boxes, sliders, check boxes;
- hover hints (the small text that appears when you point at something);
- right-click menus, scroll bars, window frames, notifications;
- file Open, Save and Import windows.

This rule covers design previews, prototypes and demo pages too. A preview built with a browser
`select`, colour input, range slider, check box, `alert` or `title` hint is rejected, because the owner
then approves a look that the real product cannot have. Every project builds its own small set of
custom parts (drop-down, switch, check box, number box with a draggable label, slider, colour picker,
menu, message box, hover hint) once, and previews and the app reuse the same set.

If something can only be done by the operating system today, we do not accept it quietly. We list it
under "Exceptions" below, we plan the custom replacement, and we remove it. An exception exists only
because the owner approved it in writing, and it is always temporary.

**Exceptions right now** (owner approved, 2026-12-05):
- The Windows file Open, Save and Import windows stay only until our own file window is built. Our
  window must do everything the Windows one does (folders, back, forward, up, places, drives, search,
  sort, list and grid views, previews, new folder, multi-select, file type filter, a name field for
  Save) and more, in our palette and motion.

## 2. The look: no common, template, or "vibe-coded" design

Never use the elements that every template or code generator uses: everything evenly rounded, pill
buttons, frosted glass, glow, gradients, centred hero blocks, three equal cards in a row, fade-up on
everything, hover lift, bounce, shimmer, spinning rings, smooth gradient progress bars, emoji as
decoration, a stock icon pack used as it comes.

Use rare, specific elements that belong to the product. In Kanvaz that is: one sharp corner on cards,
tick scales for anything that measures, crop and registration marks, the board grid, a "settle" motion
with no bounce. Every project writes its own small design language in its own `docs/DESIGN_RULES.md`
and follows it. A design that could have come from a template is rejected and redone.

## 3. The order of work: ask, design, plan, build

For every project and every feature, in this order, with the owner's OK at each step:

1. **Ask** (see rule 4). No work starts before the questions are answered.
2. **Design** in a preview first (a web page in `demo/` or similar). The owner says "go" or sends marks.
3. **Plan** in a document in `docs/`: what is built, in what order, how it is tested, what is not
   included. Unanswered questions stay visible in the plan, they are not guessed.
4. **Build** in small steps. Each step is tested in the real app, not only by reading code.
5. **Ship** only when the owner says so.

A shortcut around this order is not allowed, even when we are in a hurry.

## 4. How to ask the owner questions

Planning always includes a proper question and answer round with the owner:

- One question at a time, or a small group, never a wall of text.
- Every question has 2 to 4 clear options, and one marked as recommended with a reason.
- Questions are in simple English. Say what the choice means in everyday words. Name the app or study
  an option comes from.
- Research, reference studies, user reports, tester feedback and market checks all go into the options.
  They are part of the Q&A, not a separate thing.
- Big plans have 40 or more questions across every area: look, behaviour, speed, safety, release,
  guide, and promotion.
- Answers are written into the plan. A question without an answer stays in the plan as open.

## 5. Nothing fake ships

No placeholder, sample or demo data in anything a user can see: not a version number, a size, a name, a
date, a count or a result. Every visible word is read in the real running window before release. A check
in the test suite guards this wherever it can. A design preview may use sample content only if the page
says so.

## 6. Writing

All text that reaches a person (README, guide, release notes, in-app words, plans) follows the humanizer
rules: no em dashes, no stock AI words (delve, crucial, seamless, robust, leverage, elevate, vibrant,
testament, underscore, pivotal, showcase), no "not just X but Y", no forced groups of three, no bold
mini-headings inside bullet lists, plain verbs, short sentences. It should sound like a person.

## 7. Replies on the owner's behalf

An agent that posts a reply to an issue, pull request or chat thread ends it with exactly this last line:

*This is an automated reply written by Claude on behalf of the owner, not by the owner personally. He will read this thread too.*

Contributors are team members. The tone is casual and kind. Credit them by the name they choose.

## 8. Tell the truth about what was checked

Never say "done", "shipped" or "fixed" until it was tested in the real app. Say exactly what was
checked and what was not. If a test fails, say so with the output. Show real screenshots for visual work.

## 9. Releases

Nothing official (push to the main branch, a version tag, a published release) happens without the
owner's word. Before a release: lint and tests pass, the installer audit passes on a clean machine, a
real-app test is done, every visible string is read, and the owner has tried the final beta. A release
is only "shipped" when it is published, not a draft.

## 10. Privacy and safety

- No telemetry, and no data leaves a user's computer unless the user sends it.
- Never put a person's name, email or project into a request to an outside service without asking.
- No secrets, tokens or personal files in a repo. Never commit them.
- Tests use a scratch profile and never touch the owner's real boards or settings.
- Never delete or overwrite something before looking at it. Ask before anything hard to undo.

## 11. Everyone can use it

Text and its background pass the WCAG AA contrast rule in every theme. State is never shown by colour
alone and always has a word. Everything can be used with a keyboard. A "reduce motion" switch turns
all motion off, and the system setting is respected.

## 12. Keep the documents true

Every change updates the docs that describe it: the changelog, the guide, the README, the plan. A page
says which version it was written for. Old plans that are no longer true are corrected, not left.

## 13. Use the right tools

Use the available skills for the work (design critique, code review, testing, documentation, release
checklist, security review). The short list is in `docs/SKILLS_TOP5.md` where it exists.

## 14. Every number box can be dragged

Every box that holds a number, in the app, in a preview and in a plugin screen, can be changed by
dragging: drag its label (or the box itself) left or right. Shift moves in big steps, Alt in tiny
steps, the arrow keys step it, and a click lets you type. The cursor shows a left-right arrow over it.
A number box without a drag is a bug, and a check in the test suite guards it. Added on the owner's word, 2026-12-06.

## 15. Text cannot be selected, except errors and logs

Everywhere in the app and in previews, text on screen cannot be selected, dragged or highlighted. Only
two things may be selected and copied: error messages and logs. Fields a person types in (a note, a
text card, a name box, a search box) are editing surfaces, not display text, so they work normally.
Added on the owner's word, 2026-12-06.

## 16. Reduce motion stops every animation

The "Animations" switch in Settings and the system "reduce motion" setting both stop every animation
and transition in the app, including movement made in code (camera glides, slides, completion
effects). Nothing may move after either one is on. A test counts the running animations and must find
none. Added on the owner's word, 2026-12-06.

---

*Version 4, 2026-12-06 (rules 15 and 16, text selection and reduce motion, added on the owner's word). Version 3: rule 14, every number box can be dragged. Version 2, 2026-12-05: rule 1 covers previews and a shared custom part set. Owner: Atharva Patil | P4inz. This file is the same in every p4inz-code repo.*
