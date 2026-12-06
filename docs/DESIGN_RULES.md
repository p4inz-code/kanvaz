# Kanvaz design rules

*Locked 2026-12-05 by the owner. Every screen, graphic and animation follows this page. If a design
could have come from a template or a code generator, it is rejected and redone.*

## The rule

Never use the elements that every generated or template interface uses. Use rare, specific ones that
come from what Kanvaz is: a reference board, a light table, a contact sheet, a drafting desk.

## Banned (the common look)

Layout and shape: everything evenly rounded, pill buttons, frosted glass panels, soft coloured glow,
gradient hero blocks, centred hero with a gradient headline, three equal feature cards in a row,
a floating blob or mesh background.

Colour: purple-to-blue gradients, neon accent on near-black, gradient text, coloured shadows.

Type and icons: a default icon pack used as is, emoji as decoration, an all-caps small label over
every heading, a tracking-heavy uppercase eyebrow.

Motion: fade-up on everything, hover lift on every card, bouncy spring, shimmer skeletons, floating
idle animation, confetti, a spinning ring for progress, a smooth gradient progress bar, parallax.

Copy and content: "Welcome back", "Supercharge", "seamless", sample names like "John Doe", lorem
ipsum, stock illustration of people at laptops.

## Instead (the Kanvaz language)

Shape: one sharp corner. Cards, panels and thumbnails keep the top-left corner square and round the
other three. Controls (buttons, fields) stay evenly rounded so they still read as controls.

Marks borrowed from the drafting desk, used sparingly and only where they carry meaning:
- crop marks (short corner ticks) on the selected thing, never as decoration on everything;
- a tick scale (like a ruler or a measuring tape) for anything that measures, such as progress, size,
  zoom and time;
- registration crosses and frame numbers on contact-sheet style thumbnails;
- a faint 24 px grid under empty areas, the same grid as the board;
- coordinates and units in a monospace readout where a number matters.

Colour: neutral grey surfaces with one accent used for the single most important thing on a screen.
A second hue is allowed only to show state (ok, check, problem) and always comes with a word. See
the colour rules below.

Motion: "settle". Things arrive like a card placed on a board: a short slide and a one-pixel tick
into place, no overshoot, no bounce. Progress advances in whole ticks. Menus open with a clipped
reveal from their anchor, not a fade. Nothing loops idly. All of it is off with the Animations
switch or Windows Reduce motion.

Typography: one family used with intent. A grotesque for interface text, set at a small, firm size,
with tabular numbers wherever a value changes. A monospace for values, paths and keys. Real weights
and sizes from a single scale (12, 13, 15, 20, 28), no one-off sizes. Sentence case everywhere.

## Colour rules (so nothing is hard to see)

1. Text against its own background passes WCAG AA: 4.5 to 1 for normal text, 3 to 1 for large text and
   for icons that carry meaning. A test in `npm run validate` computes this for every theme.
2. State is never colour alone. Ok, Check and Problem are always a word, and a Problem also has a
   different shape of marker.
3. No two colours that sit next to each other and differ only in hue. Ok and Problem must differ in
   lightness as well as hue, so they stay apart for red-green colour blindness.
4. Accent text on its own tint, and text on top of the accent colour, are checked the same way.

## Added 2026-12-05 (owner decisions after the first lock board)

1. Icons: Lucide (ISC licence) is the icon set. It is a real, drawn set, so the "default icon pack"
   ban no longer applies to it. Use it at 1.75 stroke, never recoloured with more than one hue, and
   never with a rounded filled badge behind it. Credit goes in `THIRD_PARTY_NOTICES.md`.
2. Menus, drop-downs and dialogs get a three-layer shadow so they sit above the board like a desktop
   menu. The shadow is black only, never coloured. The hovered row fills with the accent.
3. Main buttons: a hard-edged light band crosses the button once on hover (about half a second, no
   gradient). It does not loop. It is off when Animations are off.
4. Every number in Kanvaz can be dragged by its name and by its box. Shift is fine, Ctrl is coarse,
   a click on the box types, the arrow keys step. No number field ships without this.
5. Update progress is a small board of tiles that settle into place, not a bar and not audio gear.
6. Previews are built from the same custom parts as the app (see P4INZ_RULES.md rule 1).

## How we check a new screen

1. Put it next to the banned list. Anything on the list goes.
2. Read it in the real window, in dark and light, at 100 and 125 percent.
3. Run the contrast test. Look at it in greyscale.
4. Turn Animations off and use it. It must still make sense.
5. Show it to the owner as a preview first. Nothing is ported unseen.

## Readability floor (2026-12-06, measured on the redrawn screens)

1. No text under 12 px. The browser `small` tag is set to 12 px.
2. Body and helper text 5:1 or better in dark and light, measured on the real background it sits on (the redrawn screens measure 5.19:1 at the worst).
3. Boundaries of fields, switches, segmented controls and search boxes 3:1 against their surroundings (token `--field`, `#6C6C88` in dark). Plain text buttons may keep the softer border because their label identifies them.
4. Red and amber text use their light text tones (`#FF7B83`, `#F0B94A`), not the fill colours, so they pass on every surface.
5. A button never inherits a dim colour from the bar it sits in. It sets its own text colour.
6. Selected and hovered rows keep their counts and hints at the secondary text colour or lighter.
7. Decorative thumbnails keep a visible outline, so empty boards do not vanish in low light.
7. Disabled controls may be dim, but they still show their label.
