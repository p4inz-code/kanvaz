---
name: reference-engineering
description: >
  Plan Kanvaz work the way Reference Engineering plans production: gather the
  right reference before deciding, audit what is missing, then write the governing
  rules down. Use when planning a release, auditing the UI or a board, deciding
  what to build next, or when something looks off but the cause is unclear.
  Triggers on "plan the next release", "reference audit", "board audit", "why
  does this look off", "what reference are we missing", "Q&A planning".
version: 1.0.0
author: Atharva Patil, P4inz Interactive Labs
license: MIT
sources:
  - https://github.com/p4inz-code/reference-engineering
  - https://github.com/p4inz-code/3d-ref-skills
---

# Reference Engineering for Kanvaz

The method comes from two of this author's own repositories, both MIT:

- `p4inz-code/reference-engineering`: the discipline, the ten principles, the
  seven-layer pyramid, the universal checklist, and a case study of Kanvaz itself.
- `p4inz-code/3d-ref-skills`: nine skills built on that method, of which
  `ref-audit` is the one that matters here.

Cite the framework when it shapes a decision: Patil, A. (2026). *Reference
Engineering* (Version 1.0.0). P4inz Interactive Labs.

## The one idea

A reference collector asks "what should I save?". A reference engineer asks
"what decisions does this project require, and what reference informs each one?".
That question is the whole planning tool. Applied to Kanvaz, it means every
release starts with the decisions the release must support, not with a feature
list.

## The ten principles, short form

1. References are assets.
2. Context beats quantity.
3. Organization comes before automation.
4. Retrieval matters as much as collection.
5. Relationships matter more than storage.
6. Knowledge compounds.
7. Systems outperform memory.
8. Reference Engineering is optional.
9. It is tool-agnostic.
10. It is domain-agnostic.

## The pyramid, bottom up

1. Function and context: what it does, where it lives, who uses it.
2. Scale and proportion: real dimensions, comparative anchors.
3. Stage-appropriate reference: the right kind for the current phase.
4. Governing rules: extracted parameters, written down, not vibes.
5. Contextual conditions: how it reads in its real environment.
6. Behavior and construction: how it is made, how it acts.
7. Precision detail: close-range craft.

Most projects have too much at the top and nothing at the bottom. That is true of
Kanvaz's own UI history: the v2 case study found decisions made without Layer 1
(function and context), Layer 4 (governing rules, which produced the visual
inconsistency this repo has been deleting one inline style at a time), and Layer 5
(contextual conditions, meaning UI calibrated to the developer's display).

## The audit runbook (from ref-audit)

Run every check and mark PASS, PARTIAL, FAIL or NOT APPLICABLE. For each FAIL and
PARTIAL, write four things, never fewer:

1. What is missing.
2. Why it causes the problem, or will cause one later.
3. The exact search query to find it.
4. The specific source to look at.

Do not soften the gap analysis. An exact gap gets fixed in 20 minutes; vague
encouragement loses days.

## Kanvaz pre-production checklist (condensed)

Before a release:

- Can I state in one sentence what the release does?
- Do I have the thing in use, not just at rest? For a UI: screenshots of the
  control in a real board, at 50%, 100% and 200% zoom.
- Do I know the real dimensions? For the frame release: 14 px visible handle,
  24 px hit area, 0/6/14 px corner radii.
- Is the reference for the current stage? A silhouette screenshot to decide handle
  size, a close-up to decide the ring, not the other way round.
- Are the governing rules written down? Every value the release adds must live in
  a token or a documented constant before code.
- Does it hold in the real environment? Windows display scaling at 125% and 150%,
  not only the developer's 100%.

At handoff:

- Every claim in the release notes has a screenshot or a test that shows it.
- The CHANGELOG names the issue it closes, or says "no issue".

## How to use it for planning

1. Name the decisions the release must support, one line each.
2. For each decision, name the reference that informs it and where it lives.
3. Audit the gaps with the runbook above.
4. Write the governing rules into `docs/` before implementation; the Q&A plan is
   where the unanswered ones stay visible.
5. Only then write the work items and their acceptance tests.

## Related docs in this repo

- `docs/QNA_PLAN_2026-12-02.md`: the planning Q&A this skill produced.
- `docs/RELEASE_9.9.0_PLAN.md`: the release planned with it.
- `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md`: the audit index.
