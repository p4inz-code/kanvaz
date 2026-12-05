# Polish programme: every old screen gets the new look

*2026-12-06. Plan only. This is the standard every screen is rebuilt to in 9.9.1 and after. It joins the screen audit (`AUDIT_SCREENS_2026-12-05.md`), the Settings catalogue (`SETTINGS_CUSTOMIZATION_9.9.1.md`) and the approved designs on the lock board.*

## What "SaaS style" and "Figma style" mean for Kanvaz

**SaaS style:** calm and clear. One obvious next action per screen, short helper text, search everywhere, a status line that says what is saved, empty states that teach, reset arrows on anything changed, presets for people who do not want to tune, and keyboard use from end to end.

**Figma style:** direct and light. Things are changed where they are (handles on the thing, a small floating bar near the selection), numbers scrub when you drag their name, thin 1 px lines, hover shows what a drag will do, and nothing jumps.

**Respect for creative artists:** your files stay yours and on your computer, no account, no tracking, nothing hides your canvas, motion can be turned off, every key can be changed, and the app stays fast on a big board. Colour accuracy is never altered by the interface.

## The card handle (Figma style): what happened to it

It was planned for 9.9.0 (`RELEASE_9.9.0_MASTER_PLAN.md`, item 2.1) and only half shipped. 9.9.0 has bigger handles and the corner shape setting. The real Figma behaviour did **not** ship. Checked in the running app on 2026-12-05:

| Planned in 2.1 | Shipped in 9.9.0 |
|---|---|
| Small square corner marks, about 8 px, never clipped | No. Corner marks are cut to quarter squares at the card edge |
| No visible marks on the edges | No. Edge handles show as long capsule marks |
| The whole edge is a 10 px invisible grab strip, with a thin accent line on hover | No |
| Marks hide on very small cards, edges stay grabbable | No |
| Right cursor per direction, `not-allowed` when it cannot resize | Partly |
| A rotate handle above the top edge, Shift snaps to 15 degrees | Only for drawn shapes. Cards come with rotation in 9.9.1 |
| Fade in over 120 ms, no bounce | No |

**Plan:** it is now block 5 of the 9.9.1 sprint, built together with card rotation, because both change the same handles. Acceptance is the one in the master plan: at 50, 100 and 200 percent zoom a drag that starts on any grab area resizes, Shift frees the aspect, nothing is clipped, and 3D and video cards behave the same. It is a new line in the sprint table.

## Settings UI audit (the planned window, drawn in `demo/settings-9.9.1`)

| # | Finding | Change made in the drawing | Still to do in the build |
|---|---|---|---|
| 1 | Switches were named "toggle" for a screen reader | Each switch carries the setting name and `role="switch"` | Same in the app |
| 2 | Long drop-downs for two or three choices | Segmented controls for Theme, Density, Scroll, Title bar, Channel, Key set, Menu type | Keyboard arrows between segments |
| 3 | Corner shape and Grid style were words only | Visual tiles that show the result | Add Radial design tiles after the vote |
| 4 | No way to start from a good look | Three presets (Studio, Paper, Night shift) that set several options in one click | Save your own preset |
| 5 | Nothing said whether a change was saved | A status line, "All changes saved", with the count of changed settings | Show "Saving" for slow settings |
| 6 | Changed rows were only tagged | A reset arrow on each changed row, Reset all at the top | Reset one group |
| 7 | The rail was mouse only | Not yet | Up and Down in the rail, Enter to open, Ctrl+K for search |
| 8 | Search hid the category | Not yet | Show the category name beside each result |
| 9 | Contrast of small grey text not measured | Not yet | Measure in both themes, raise under 4.5 to 1 |
| 10 | Window not tested at 900 px wide | Not yet | Rail collapses to icons, preview drops below |

## Every old screen and its target

| Screen | Today | Target | Block |
|---|---|---|---|
| Home | Equal cards, template look | Home v3: last board first, greeting on first visit only | 8 |
| Title bar and island | Cut-off text buttons, 20 controls in a row | Icon tools, grouped, extra tools behind the dots, radial menu for the rest | 3d, 3e |
| Cards and handles | Even rounded corners, pill badges, clipped handles | One sharp corner, square chips, Figma-style handles and rotate | 5, 9 |
| Properties | Plain fields, no rotation | Scrub fields (drag the name), angle box, grouped sections, reset arrows | 5 |
| Layers | A flat list | Frames as groups, drag to reorder, search | 3b |
| Tasks | Simple list | Same row style as Settings, empty state that teaches | 9 |
| Map view | Old chrome | New toolbar, same island rules | 9 |
| Settings | 40 rows in a strip | The full window above | 4 |
| Shortcuts | Three narrow columns | One list with search and Change on each row | 4 |
| Doctor | Plain list | Score, parts map, history as drawn on the lock board | later |
| About | New text, old card | Same dialog helper, one sharp corner | 2, 9 |
| Update card and Updating | New | Done in 9.9.0, check against the dialog helper | 2 |
| Command palette | Old list | Same row style, recent first | 9 |
| Context menus | Single shadow | Three-layer shadow, radial option | 3e, 9 |
| Toasts and tooltips | Old | Same shadow and corner, longer hold for messages with an action | 9 |
| Setup window | Light only, sample readouts | Light and dark, real size and free space, no fake numbers | 10 |

## How it stays consistent

One set of parts, written once in `src/parts.js` and `parts.css`: segmented control, tile chooser, switch, drop-down, slider with a number box, swatches, key capture box, dialog helper, toast, tooltip. A new screen may not use anything else. The native-parts check in `npm run validate` already enforces the first half of that rule. A second check will list every control without a name.

## Order

1. Parts and the dialog helper (blocks 1 and 2). 2. Settings window (4). 3. Handles, rotation, Properties (5). 4. Home (8). 5. Everything else in the table (9). 6. Measure contrast, run the skills again, and read the screens at 900 px and at 200 percent zoom.
