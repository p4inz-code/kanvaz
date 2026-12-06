# Radial right-click menu: audit of the eight drawings

*2026-12-06. Version 2 of `demo/radial-menu/index.html`. Checked with the better-accessibility, better-layout and better-ui rules, by using each design in the browser. Preview only, nothing is built in Kanvaz.*

## What the first drawings got wrong, and what changed

| # | Problem found in version 1 | Skill rule | Fix in version 2 |
|---|---|---|---|
| 1 | No keyboard path at all | keyboard support (2.1.1) | M opens it, arrows move, 1 to 8 pick a slot, Enter picks, Escape closes |
| 2 | Slots had no names for a screen reader | accessible names (4.1.2) | `role="menu"`, every slot is a `menuitem` with an `aria-label`, a polite status line announces the selection |
| 3 | The menu was cut off when opened near a window edge | layout, growth and clipping | The centre is moved in so the whole menu stays on screen. Checked at the top-left corner for all eight |
| 4 | The half fan only fanned up or down | layout | It opens away from the nearest edge of the four |
| 5 | The two-ring design had no real second ring | design promise | Hovering a slot opens a three-choice outer ring (in place, linked, to board) |
| 6 | The card centre tabs did nothing | design promise | Actions, Arrange and Style swap the eight slots |
| 7 | Slot positions were fixed, no customising | owner request | Click a slot to change its action, a tick-scale size slider, a flick-to-pick switch |
| 8 | Maya style showed no highlight on the word | feedback | The chosen word lights up and a trail line follows the mouse |
| 9 | A 140 ms scale-in with no care for position | better-motion, reduced motion | Settles in at 140 ms, no bounce, off when the system asks for reduced motion |
| 10 | The animation moved the menu away from the mouse for the first frames | found while testing | Position and animation are on separate groups |

## What is still open for the real build

1. Two-ring choices are sample text. In Kanvaz each slot defines its own choices.
2. Right-click while a card is selected versus on empty board needs different default slots. The plan has slots per card type.
3. Touch and pen: a long press should open it. Not drawn yet.
4. A 150 ms hold before the menu appears, so a quick right-click and release can open the plain list menu. Owner to decide.
5. The real menu must also respect the card's lock and the read-only presentation mode.

## How the eight compare

| Design | Fastest to pick | Easiest to learn | Fits Kanvaz look | Risk |
|---|---|---|---|---|
| 1 Blender pie | high | high | medium | wedges are the common look |
| 2 Maya marking | highest, once learned | low | high | words only, hard at first |
| 3 Two rings | high | medium | medium | second ring needs room |
| 4 Square dial | medium | high | highest | needs hover for names |
| 5 Half fan | medium | high | high | uses more screen on one side |
| 6 Tick dial | medium | medium | highest | icons only |
| 7 Pie plus list | high | highest | medium | takes the most room |
| 8 Card centre | medium | high | high | most to build |

A suggested pick: 4 (square dial) as the default look with 7's list menu one Shift away. The owner decides.

## The final four (2026-12-06)

The owner read the beta lab replies on issue 5 and chose four: 1 (Blender pie), 3 (two rings), 6 (tick dial) and 8 (card centre). Rad voted 1, 3 and 5. Gabriel voted 1, 8 and 6, and asked for icons on the wheel with the names in the middle, and a wheel look instead of squares. All four now follow that. Page: `demo/radial-menu/final.html`. The square dial and the half fan are dropped.

**How they are customised**
- Slots: drag a command from the list onto a slot, drag a slot onto another to swap, drag a slot back to the list to empty it. Click a slot then a command works too, for people who do not drag.
- Three wheels (Actions, Arrange, Style), each with its own slots per card type (picture, note, frame, shape).
- Each wheel has its own opener: right button, middle button, or a held key (Q). Giving one away swaps it with the wheel that had it. Shift plus right button always opens the plain list.
- Size slider, flick to pick on or off, reset all slots. In the card centre design, tabs under the hub switch wheels without closing it.

**Checked in the browser:** all four open from the right button and the middle button, the name shows in the hub, a flick picks, a drag from the list changes a slot, and there are no console errors. Still open for the build: a 150 ms hold before opening, touch and pen long press, lock and read-only rules.
