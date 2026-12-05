# Top 5 skills for each kind of work

*Written 2026-12-05 for the p4inz-code projects. The same file lives in every repo so whoever opens
one finds it. It is a short working list, not a catalogue.*

A skill is a packaged set of instructions that Claude loads for one kind of task. The ones below are
split into two groups. "In use" skills are already installed in the owner's setup and have been used
or checked here. "Worth adding" skills come from public lists and were not installed or tested for
this note, so look at each repo before relying on it.

## Building the app (JavaScript, Electron, Rust)

In use:
1. `engineering:debug`: reproduce, isolate, diagnose, fix, for bugs where the cause is not obvious.
2. `engineering:code-review`: a pass over a change for correctness, security and missing cases.
3. `engineering:testing-strategy`: what to test and how, before writing tests.
4. `code-review`: reviews the current diff at a chosen depth, with an optional fix pass.
5. `simplify`: cleanup after a change, for reuse and plainness.

Worth adding: a Playwright best-practices skill (the
[currents-dev one](https://github.com/currents-dev/playwright-best-practices-skill) is the most starred)
for browser-driven checks of renderer screens.

## Design and interface

In use:
1. `kanvaz-card-audit`: this project's own audit of every card type and state with real screenshots.
2. `design:design-critique`: structured feedback on hierarchy, usability and consistency.
3. `design:accessibility-review`: contrast, keyboard use, touch targets, screen readers.
4. `design:design-system`: naming and token drift, component documentation.
5. `design:ux-copy`: button labels, empty states, error messages.

Worth adding: Anthropic's own
[frontend design and canvas design skills](https://github.com/anthropics/skills) for polished first
drafts, then run the critique skill over the result.

## Writing, guide pages and community

In use:
1. `humanizer`: removes the stock phrases and dashes. Every word that ships goes through it.
2. `engineering:documentation`: guides, READMEs, runbooks.
3. `customer-support:draft-response`: replies to users that are specific and kind.
4. `customer-support:kb-article`: turns a solved problem into a guide or FAQ entry.
5. `customer-support:ticket-triage`: sorts an incoming issue by urgency and duplicates.

Rule that goes with these: a reply posted by an agent ends with the automated-reply line in
`AGENTS.md`.

## Releases, installers and safety

In use:
1. `engineering:deploy-checklist`: what to verify before and after a release.
2. `run`: starts the app and checks a change in the real window.
3. `security-review`: a review of the pending changes for security problems.
4. `engineering:incident-response`: triage and a plain post-mortem when something ships broken.
5. `operations:runbook`: exact steps for a repeatable task, such as cutting a release.

Rule that goes with these: nothing is called shipped until the release shows as published, the
installer audit has passed on a clean machine, and every visible string has been read in the real
window (the 9.8.9 setup window shipped demo values, and this is the checklist that stops that).

## Planning and product

In use:
1. `product-management:write-spec`: turns an idea into a scoped spec with success measures.
2. `product-management:roadmap-update`: reorders the queue when something new arrives.
3. `product-management:synthesize-research`: turns tester feedback into themes and priorities.
4. `product-management:brainstorm`: a sharp partner for a half-formed idea.
5. `product-management:competitive-brief`: what other tools do and where we differ.

## Marketing and promotion (planned, after the product work)

In use:
1. `marketing:campaign-plan`: objectives, audience, channels and a calendar.
2. `marketing:content-creation`: posts, release notes, landing page copy.
3. `marketing:brand-review`: checks copy against the voice and style rules.
4. `marketing:seo-audit`: keywords and on-page checks for the website and guide.
5. `anthropic-skills:canvas-design`: static posters and graphics.

Worth adding: a motion or video skill for the planned promo reel, chosen after the outline in
`DESIGN_9.9.0_LOCK.md` is agreed.

## Where to look for more

- [anthropics/skills](https://github.com/anthropics/skills): Anthropic's own skills.
- [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills): the largest list.
- [hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code): a more selective list, with notes.
- [travisvn/awesome-claude-skills](https://github.com/travisvn/awesome-claude-skills): a smaller list focused on Claude Code.

Before adding a skill from any list: read its `SKILL.md`, check what it can run, and try it on a
throwaway branch. A skill is code that tells Claude what to do, so it gets the same care as a
dependency.
