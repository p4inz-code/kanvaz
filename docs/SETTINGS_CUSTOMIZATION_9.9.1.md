# Settings: what you can customise in 9.9.1

*2026-12-06. Design note for the Settings window (`demo/settings-9.9.1`). It lists every option we will offer, what kind of control it is, and whether it exists today. Plan only, nothing here is built.*

## How the window works (the rules for every option)

1. Every change shows at once on the board. There is no Apply button.
2. Every row has a name and one short sentence under it when the name is not enough.
3. A row that differs from its default gets a "changed" tag and a small reset arrow.
4. One search finds any option, and the match is highlighted.
5. Settings are saved per profile. Export and import move them to another computer.
6. Nothing is hidden: if Kanvaz does it differently for different people, there is a setting for it.

## Control types we use

Switch, drop-down (our own), tick slider with a number box, colour swatches plus our colour picker, key capture box, list editor (island, slots, keys), and one-click buttons. No browser controls.

## The options, by group

Status: **exists** is already in 9.9.0, **new** is built for 9.9.1.

### Appearance

| Option | Control | Default | Status |
|---|---|---|---|
| Theme | drop-down (Dark, Light, plugin themes) | Dark | exists |
| Accent colour, set per theme | swatches and picker | purple in dark, blue in light | new |
| Density | drop-down (Comfortable, Compact) | Comfortable | new |
| Text size | slider 90 to 130 percent | 100 | new |
| Corner shape | drop-down | Soft | exists |
| Card shadows | switch | on | exists |
| Animations | switch | on | exists |

### Canvas and input

| Option | Control | Default | Status |
|---|---|---|---|
| Grid lines | switch | on | exists |
| Grid style (reference, ruled, game tiles) | drop-down | Reference | exists |
| Grid colour | swatches, Auto | Auto | exists |
| Background colour | swatches, Auto | Auto | exists |
| Snap to grid and its step | switch, drop-down | off, minor | exists |
| Drag-zoom speed | slider | 5 | exists |
| Ctrl+scroll zoom speed | slider | 3 | exists |
| Scroll gesture | drop-down | Automatic | exists |
| Left-drag on empty canvas pans | switch | on | exists |
| Double-click creates a note | switch | off | exists |
| Ctrl plus left-drag zooms (tablets) | switch | off | exists |

### Drawing

| Option | Control | Default | Status |
|---|---|---|---|
| Stroke colour | swatches and picker | accent | new |
| Thickness | number box | 3 | new |
| Fill by default for shapes | switch | off | new |
| Arrow head (open, sharp triangle, dot, none) | drop-down | Open | new |
| Number keys 1 to 8 for tools | drop-down (Kanvaz default, Kanvaz classic) | default | new |

**Number keys 1 to 8:** 1 Pen, 2 Highlighter, 3 Line, 4 Arrow, 5 Rectangle, 6 Ellipse, 7 Eraser, 8 Triangle, and pressing 8 again cycles to Diamond and Star. Every one is a rebindable action (`scratch.tool1` to `scratch.tool8`). "Kanvaz classic" keeps 1 to 7 as they are today, with 8 unused.

### Island and menus

| Option | Control | Default | Status |
|---|---|---|---|
| Island tools: hide, add four of your own | list editor | all shown | exists |
| Island position (top or bottom) and size | drop-down, slider | top, normal | new |
| Right-click menu type | drop-down (Radial, List) | Radial | new |
| Radial design | drop-down of the four chosen designs | chosen by the beta lab vote | new |
| Radial slots, per card type | list editor | sensible defaults | new |
| Radial size | slider | 100 | new |
| Flick to pick | switch | on | new |

### Cards

| Option | Control | Default | Status |
|---|---|---|---|
| Default card width | drop-down | 600 | exists |
| Image card border | drop-down | Hairline | exists |
| Hide title and border on image cards | switch | off | exists |
| Preview quality for 3D, PDF, Adobe | drop-down | Low | exists |
| When you crop a picture | drop-down | shrink | exists |
| Default frame colour and border | swatches, drop-down | none, dashed | new |

### Keys

| Option | Control | Default | Status |
|---|---|---|---|
| Key set (Kanvaz default, Kanvaz classic) | drop-down | default | new |
| Change any key | key list with search and capture | n/a | exists |
| Reset all keys | button | n/a | exists |

### Files and startup

| Option | Control | Default | Status |
|---|---|---|---|
| Show Home Screen on startup | switch | on | exists |
| What a launch opens (last board, blank, Home) | drop-down | last board | new |
| Autosave every | drop-down | 30 seconds | exists |
| Recent boards kept | drop-down | 12 | new |
| Confirm before deleting a card | switch | off | exists |

### Accessibility

| Option | Control | Default | Status |
|---|---|---|---|
| Reduce motion | switch, follows the system | system | new |
| High contrast | switch | off | new |
| Focus ring thickness | drop-down | 2 px | new |

### Window and updates

| Option | Control | Default | Status |
|---|---|---|---|
| Title bar (show, auto-hide, remove) | drop-down | Always show | new |
| Always on top | switch | on | exists |
| Check for updates, only when asked or on a timer | switch | on | exists |
| Update channel (Stable, Beta) | drop-down | Stable | new |

### Advanced

| Option | Control | Default | Status |
|---|---|---|---|
| Export or import settings | buttons | n/a | new |
| Reset every setting (boards are never touched) | button | n/a | new |
| Run the Doctor | button | n/a | exists |
| Show frame rate and card ids | switches | off | exists |

## What this adds up to

About 49 options in 10 groups. 19 are new, the rest move over from the current panel into the new window. The biggest new pieces are accent colour per theme, the radial menu options, the key set, and accessibility.

## Open questions for the owner

1. Should "Update channel: Beta" exist in the public app, or stay a beta lab setting only?
2. Should text size scale the whole app, or only the side panels and Settings? Suggested: the whole app.
3. Should every card type get its own default look (picture, note, frame, shape)? Suggested: yes, in a second step after 9.9.1.
