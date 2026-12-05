# 9.9.1: speed, a stronger backend, bug bounty, type and colour

*2026-12-05. Plan only, except where it says "built". It follows `docs/DESIGN_RULES.md`: no common
template look, rare and specific elements, Kanvaz's own language. The full redesign and the simplified
Settings drop in 9.9.1, so this page is what that release is made of.*

## Where we stand

Built in the 9.9.0 branch and tested: the update card (tick scale, real size and speed, cancel, silent
restart with an unsaved-work step), state colours that stay apart for colour blindness, and the checks
that keep both from regressing. Everything below is next.

## 1. Fast

Rule: measure first, fix the biggest number, measure again. Nothing is "optimised" on a guess.

Measure, in the real app, on a mid laptop and a low one:
- cold start to first usable board, and to the Home Screen;
- open a board of 100, 500 and 2000 cards;
- pan and zoom frame rate on each, with images, GIFs and a 3D card on screen;
- memory after 30 minutes of use, and after opening and closing 20 boards;
- Map View with 500 nodes.

Likely wins to check first (each is verified before it is done): lazy-create card DOM that is far off
screen, draw only the visible part of the grid and strokes, decode pictures at the size they are shown,
pause GIFs and videos that are off screen, throttle thumbnail generation, move save and export work off
the main thread, and keep the startup path free of work that can wait.

Targets to hold: first board usable in under 1.5 s on the mid laptop, 60 frames per second panning a
500-card board, no frame over 50 ms while drawing. A performance check that runs the measurements and
fails on a regression is added to the release checklist.

## 2. A stronger backend and a reliable connection

Kanvaz makes very few network calls (updates, the plugin catalog, templates). Each one must behave well:
- one shared request helper with a timeout, a limited number of retries with growing waits, and a clear
  reason when it fails (offline, blocked, slow, server error);
- the update download resumes after a break and verifies its checksum before it can be installed;
- an honest offline state: nothing hangs, nothing pops up later, the Doctor says what failed;
- every request goes through `net-guard`, with the allowed hosts in one list and a test that no call
  can reach another host;
- crash safety: autosave stays atomic, a board file is never half written, and a damaged board opens
  from its last good copy with a plain message;
- a long-run soak test (open, edit, save, undo, switch views, thousands of steps) that must end with no
  error and no memory growth beyond a set limit.

## 3. Bug bounty, like the beta lab does

Gabriel's reports are the model: real use, a clear title, exact steps. We formalise it:
- an "Open bug hunt" page in the guide and the beta lab, saying what is in scope (the app, the
  installer, the Doctor, the guide) and what is not;
- a GitHub label, "bounty", and a credits list in each release's notes, with the name the person wants
  shown (handle or real name, their choice);
- rewards that fit a free project: a credit, the beta lab role, an early look at the next release, and
  a thank-you line in the CHANGELOG. No cash is promised;
- a monthly audit sweep by us in the same spirit: one area per sweep (drawing, cards, Map View,
  installer, Doctor), a written list of what was found, and every finding fixed or filed;
- severity is by what it does to someone's work: lost work, a wrong result, a crash, a visual fault.

## 4. Type and colour, refined

Type, one family used with intent:
- a grotesque for the interface and a monospace for values, paths and keys, both shipped with the app so
  it looks the same offline on every machine;
- one scale only (12, 13, 15, 20, 28), sentence case, tabular numbers wherever a value changes;
- the candidate pairs are compared on real screens in the preview before any is chosen. The owner picks.

Colour, already started:
- the contrast test holds AA for text and meaningful icons in both themes;
- state is never colour alone, and ok and problem differ in lightness;
- next: a second pass on the accent (a single hue that works on both themes), an audit of every hard-
  coded colour left in the code, and a greyscale check of every screen.

## 5. Simple, wide and creative

Simplicity is the product. Each screen answers "what is the one thing to do here?" and shows only that
first, with the rest one step away.
- Settings: six groups at most, each row in plain words, the rare ones under Advanced, and a search that
  finds everything. Every setting that a normal person never needs is removed or moved.
- Wider scope without more clutter: the tray, plugins and categories carry the extras (3D, 2D, and later
  more) so the core stays small.
- Creative use: the board is the product, so the new things people can do on it (draw, frames, rotate,
  rich text, adjust a picture) are what we spend the effort on.

## 6. Infographics, in the Kanvaz language

Information graphics follow the design rules: a tick scale for anything that measures (done for update
progress), a frame-number strip for the Home Screen's recent boards, a registration-mark marker for the
selected thing, and a monospace readout for values. No pie charts, no donut rings, no gradient bars.
The Doctor result and the Home colour strip are redrawn the same way, and each is shown in the preview
before it is built.

## What the owner decides next

1. The type pair, once the previews are up.
2. The performance targets above, or other numbers.
3. The reward list for the bug hunt.
4. Which of the infographic pieces come first.
