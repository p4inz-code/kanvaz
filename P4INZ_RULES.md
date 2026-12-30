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

Rule 26 says how the questions and the plan are done. Rule 27 says how the finished thing is tested.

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

## 14. Clean up after every job

When a job is done, remove everything it made only to get the job done: temp folders, scratch files,
screenshots and video frames, logs, caches from test runs, test browser profiles, tools or browsers
downloaded for one use, and build output that is not part of the repo. Never commit that kind of file.

- Look before deleting (rule 10). Delete only what this job made, by its exact path. Never touch the
  owner's files, repos, settings or anything that was there before the job started.
- Stop every server and program the job started, by its own process id, and nothing else.
- Heavy work (video, renders, large captures) checks free disk space first, goes on a drive with plenty
  of room, runs at low priority and never fills C: or risks crashing the PC. If it cannot be done
  safely, it is not done.
- The last message says what was removed and what was kept on purpose (for example a final file the
  owner asked for), and where it is.
- Clear the temp files at the end of every job, every time, without being asked. That includes what the job left in the
  system temp folder, the scratch folder of the agent and the test profiles. The job is not done before this is done.
- **Never pile up trash files anywhere**: delete scratch screenshots, one-off capture scripts, test profiles, and temporary build artifacts (`*.blockmap`, `*__uninstaller.exe`, `Temp` sandboxes) immediately after verification, and confirm `git status --short` has zero untracked junk before reporting done.

## 15. When the owner says AFK

When the owner says "IM AFK" (away from keyboard), or says to run unattended:

- Keep working without stopping to ask. Do not leave the work waiting on a question.
- Decide small things yourself, pick the safer and reversible choice, and write each decision down so the
  owner can change it later.
- Use the available skills, test in the real app, and audit your own work before calling it done.
- The other rules still hold. Nothing is pushed or released without the owner's word, nothing is deleted
  that you did not make, and nothing private is published.
- Anything that truly needs the owner (a password, a permission dialog, a file only they have, a design
  choice that cannot be undone) waits. Do the rest, and list what is waiting in the last message.

## 16. Never repeat a mistake

Every mistake that reaches the owner or the live site makes the work stronger:

- Find the real cause and fix it there. Do not only hide what was seen.
- Add a check that would have caught it (a test or a step in the audit), run it, and keep it.
- Write it in `docs/MISTAKES.md`: what happened, why, and the check that now stops it. Read that file
  before starting work.
- A check only counts for what it can see. A button that works can still look wrong, so look at the real
  screen on phone, tablet and desktop sizes before calling a change done.
- Measure before and after any change made for speed or sharpness. If it got worse, take it back.

## 17. Animation is craft: it must pass an animator's eye

Every movement on a site or in an app has to be refined enough that a professional animator would call it
good work. This is the standard, not a wish:

- No movement starts or stops abruptly. Each one eases in and out, settles without a bounce, and has a
  clear lead, with the rest following it and overlapping it.
- Frame rate is part of the animation: 60 frames a second on every size from a phone to 4K, with no
  jitter and no lag. If a screen cannot keep up, quality is traded for smoothness, never the reverse.
- Every animation is tested frame by frame: positions and speeds are recorded for every frame and checked
  for jumps, overshoot and sudden changes, and real frames are looked at by eye in the whole range.
- No card, screen or object may look torn, half drawn, off centre or unfinished at any frame.
- Use the animation skills for the work, and for any animation that gets a complaint, rebuild it slowly and
  carefully instead of adjusting numbers.

## 18. Alignment: everything sits where it belongs, on every screen and every format

Pages, pictures, videos, animations, exports and the share image all follow the alignment skills in
`docs/ALIGNMENT.md`. The skills are the method, and this rule makes them binding:

- Before building, say which skills apply (the table in `docs/ALIGNMENT.md` maps each situation to its skills).
- Nothing the visitor reads or presses leaves the screen or sits under a fixed bar, a notch or another control.
  The header, the bottom bar and every fixed part are measured at 320, 360, 390, 430, 768, 1024, 1366, 1920,
  2560 and 3840 wide, in portrait and landscape.
- Text and controls sit on one grid and one set of side margins. A thing that breaks the grid does it on purpose.
- Media is never stretched. Every picture and video has a fixed frame, a focal point and a stated fit
  (contain for screens with text in them, cover with a focal point for photographs).
- Rendered media (films, GIFs, share images) keeps text inside its safe zone for every format it ships in.
- Animated things start and end on aligned positions, and rest on whole device pixels.
- `npm run audit` looks for parts past the screen edge and stretched media, and a failure blocks a push.

## 19. Everything interactive works, shows it, and can be undone

Every link, button, switch, card and control the visitor can touch:

- Has a visible state for rest, hover, focus, press and disabled. In every state its text and its icon stay readable:
  a fill that arrives on hover never hides the words on it.
- Can always be put back. A switch shows whether it is on, and the way to turn it off is as visible as the way to
  turn it on. Pointing at something never changes its state, and nothing the visitor starts can only be stopped by
  luck.
- Works with a pointer, a finger and a keyboard, with a hit area of at least 44 by 44 pixels on a touch screen.
- Is tested by moving the pointer onto it, in light and in dark, on every page. `npm run audit` does this and a
  failure blocks a push.

## 20. Present with a purpose

Each screen decides what to show, what to keep, what to leave out, where each thing sits, why, and how, before it is
built. The method and its eight skills are in `docs/PRESENTATION.md`.

- One subject per screen. Everything else supports it or is cut.
- No empty box. A box has real content in it (a picture, a word, a number) or it is not there. A placeholder is allowed
  only when it says it is one and is not clickable.
- Each phone, tablet and desktop screen is edited for its own size: what is dropped is chosen, not squeezed.
- The reason for a thing being on a screen can be said in one line. If it cannot, it goes.

## 21. Audit the way the owner audits

The owner finds mistakes by using the site, so the audit does the same:

- The real build, in a real browser, at the owner's own sizes (a laptop at 1536 by 730 and 1440 by 900, a phone at 360,
  375 and 390, a tablet at 768 and 1024), light and dark.
- Point at every control, press every switch and undo it, scroll with the wheel, the keys and a finger, open every
  window, and look at every state, not only the first screen.
- Every screenshot the owner sends is answered one by one, with what was found, what was changed and what was checked.
  Every mistake the owner finds gets a check that would have caught it (rule 16).

## 22. Colour works in light and in dark, for everything

Every element on a screen has a light version and a dark version, and both are looked at:

- Colours come from the theme (the page variables, or a palette that has a light and a dark pair). A colour typed into a
  script or a style for one theme only is not allowed, because it will be wrong in the other.
- This covers text, buttons, lines, icons, pictures, canvases, 3D models, shapes, shadows and the share image.
  A dark object on a dark ground, or a light one on a light ground, is a fault, in either theme.
- Text meets the contrast rule (rule 11). Objects and lines are at least 3 to 1 against the ground behind them.
- Before anything ships, each page is switched to the other theme and looked at, with its objects, windows and states
  open. `npm run audit` checks text contrast in both themes. The objects are checked by eye until they get a test.

## 23. Every number box can be dragged

Every box that holds a number, in an app, a preview or a plugin screen, can be changed by dragging its label (or the box
itself) left or right. Shift moves in big steps, Alt in tiny steps, the arrow keys step it, and a click lets you type.
The cursor shows a left-right arrow over it. A number box without a drag is a bug, and a check in the test suite guards it.

## 24. Text cannot be selected, except errors and logs

In an app and in previews, text on screen cannot be selected, dragged or highlighted. Only error messages and logs can be
selected and copied. Fields a person types in (a note, a text card, a name box, a search box) work normally.

## 25. Reduce motion stops every animation

The animation switch in Settings and the system "reduce motion" setting both stop every animation and transition,
including movement made in code (camera glides, slides, completion effects). Nothing moves after either one is on. A test
counts the running animations and must find none.

## 26. Plan with questions before building

This is how the Ask and Plan steps of rule 3 are done. Before anything is built, every section of the project goes
through these stages in this order. Each stage is a round of questions with the owner, asked the way rule 4 says.

1. Technical: what it runs on, what it needs, what can break, speed, safety, and what already exists that we can use.
2. Logical: who does what and in which order, what happens when something goes wrong, and what a new user will expect.
3. Design: the look, the layout, the motion, the words and the names. Naming the product, its parts and its buttons
   belongs here. A design is shown as a preview.
4. Market: who needs it, what they use today, what that costs, what they complain about. Every fact has its source.
5. Features: what is in the first version, what comes later, what is left out, and why.
6. Audit together: the owner and the agent go through all the answers and decide if it is worth building. The verdict is
   written down as go, change or drop, with the reason. "Drop" is a good answer when it is the true one.

Building starts only after a "go" at stage 6. A small fix does not need the whole round, but a new feature does.

## 27. Test like five real people using the whole product

Tests that press one button prove that the button works. They do not prove that a person can do their job. So before a
beta or a release, the product is also tested like this:

- Choose five people who would really use it, each with a name, a job, a skill level and their own habits. At least one
  is new to it, one is in a hurry, and one uses only the keyboard.
- Give them one small real project and take it from the first start to the final delivery. Between them the five use every
  feature. A list of all features is ticked off, and a feature nobody used is named in the report.
- They work through the real screens, with a pointer and a keyboard, in the real app. A shortcut through the code does not
  count. If the product is for teams, the five work on the same project.
- At each step, look at the screen and ask: would this person know what to do next, did it do what they expected, how many
  steps did it take, and what annoyed them?
- Then audit from the notes, one person at a time: what was bad and what was good. Fix everything bad. Make the good
  things better. Run the same story again until none of the five gets stuck.
- Keep the story as a test in the repo so that it runs again for the next version, and write the findings in `docs/`.

People made up for a test are never shown as real users, reviews or numbers (rule 5).

## 28. Every repo is a professional repo

- Each repo has a README (name, one-line promise, download or start, true facts, real screenshots, how to start, links),
  a changelog, a licence, `SECURITY.md`, `SUPPORT.md`, a privacy page for anything people install or sign in to, a
  contributing guide when outside help is welcome, notices when it ships other people's work, issue forms, a pull request
  template, and workflows that really run.
- It has an icon, a banner, a share image and current screenshots of the real product. No stock pictures and no AI art.
- Versions, prices, features and links match the product today. They are checked with every release.
- Only documents that are true for that repo are added. Private and public repos stay separate: source code, keys, plans
  and customer data of a paid product never go into a public repo.
- It has a user guide, and a private source repo also has documents for developers.
- Text that people read goes through the humanizer rules (rule 6) before it is committed. Never invent users, reviews,
  numbers or awards, and never promise what is not built.
- An agent that works in a repo that falls short says what is missing and offers to fix it. It does not change repos the
  task is not about, and this rule is not permission to publish (rule 9).

## 29. Check CI and what your actions caused

- After every push, merge, tag or workflow run, list every run it started, wait for each one and read its result.
- Read the log of every failed run, fix the cause and run it again. Work is not done while a run is red or still going.
- A green tick has to mean it passed. A step that hides a failure is a bug.
- Check the result too: the site shows the change, the file exists and has the right size.
- Look at the scheduled workflows at the start of a session. Say what was checked, with the run ids.

## 30. Go easy on the owner's PC

- Never heat up the PC or make it lag. Processor and memory use stay under 85 percent, also when other agents work.
- One heavy job at a time, at low priority. While the owner plays a game or works, only light work without windows.
- Test windows open one at a time, and only when the owner has agreed to it or is away. If the PC crashed during a test,
  that test does not run again before the owner says so.

## 31. One public address

Only the owner's business address is ever shown or used, in apps, documents, websites, licences, commits and messages. The
address of a private or tool account is never written anywhere. If it is not clear which one is meant, ask.

## 32. Look after the repo with every push

This is the everyday way of working. The owner does not have to ask for it again.

- One piece at a time: build it, test it for real, fix it, test it again, then go to the next piece.
- Before every push, clear the trash files (rule 14) and look at `git status`. Nothing that does not belong goes in.
- In the same push, bring up to date what the change touched: changelog, README, guide, developer documents, version
  numbers, screenshots and links (rules 12 and 28).
- After every push, check CI and the result (rule 29), and fix what the push broke before new work starts.
- Leave a short pause between closing one heavy program and opening the next, so the PC is not strained (rule 30).
- When a rule is added, it goes into this file in every repo. Compare the copies first, so that no rule is lost.
- This rule is not permission to publish or release (rule 9).

---

*Version 13, 2026-12-30 (rule 32, looking after the repo with every push; one line about trash files, first written in the beamdrop
copy, added to rule 14; nothing removed; on the owner's word). Version 12, 2026-12-29 (lines added to rules 14 and 28; rule 30, going easy on the PC; rule 31, one public address; nothing
removed; on the owner's word). Version 11, 2026-12-25 (rules 23 to 25 brought back from the copy of 2026-12-06; rule 26, planning with questions; rule 27, testing
like five real people; rules 28 and 29, professional repos and checking CI; all on the owner's word; version 10 added rule 22, colour in light and dark; version 9 added rules 19 to 21, interactive things work, presentation with a purpose, auditing the way the owner audits, added on the owner's word; version 8 added rule 18, alignment on every screen and format; version 6 added
rule 17, animation is craft; version 5 added rule 16, never repeating a mistake; version 4 of 2026-12-16 added rule 15,
working while the owner is away; version 3 of 2026-12-15 added rule 14, cleaning up after every job; version 2 of
2026-12-05 made rule 1 cover previews and a shared custom part set). The portfolio's own standards are not here: they
live in that repo's `docs/STANDARDS.md`. Owner: Atharva Patil | P4inz. This file is the same in every p4inz-code repo.*
