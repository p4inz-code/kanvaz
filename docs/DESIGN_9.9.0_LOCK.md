# Kanvaz 9.9.0: designs to lock

*Written 2026-12-05. This is the one place the owner reads before locking the 9.9.0 designs.
Anything marked "built" is in the beta lab. Anything marked "next" is built in this release run.
Anything marked "9.9.1" is designed here and built after the release.*

## The Q&A that decided this

| # | Question | Answer |
|---|---|---|
| 1 | Where do New, Open, Import and Save go? | The right side of the title bar, beside Settings, Help and the avatar. Not the left, so Kanvaz does not copy every other app. Industry standard layout otherwise, friendly and free |
| 2 | Where does the search bar appear? | Directly under the island, centred, sliding down |
| 3 | How does motion work? | One shared system in `src/motion.css`, with the Animations switch also following Windows Reduce motion. Built |
| 4 | Which layout changes ship today? | Slim title bar, rounded canvas with a margin, Tab hides every panel, handles that scale with zoom |
| 5 | Hand and Frame? | Both, today |
| 6 | Industry-standard default keys? | 9.9.1, with a "Kanvaz classic" preset |
| 7 | Home Screen as launcher? | Add Check for updates, What's new and a Doctor Start Menu shortcut now. A full creative redesign comes after 9.9.1 |
| 8 | References? | Research public pages, design in our own look, copy nothing |
| 9 | Live test in the real app? | Yes, scratch profile only |
| 10 | Frame behaviour? | A labelled dashed box, cards fully inside it move with it |
| 11 | Where does the unattended run stop? | After the final 9.9.0 beta is built and checked. Nothing official is touched |
| 12 | Selecting drawn shapes and annotations? | Asked by the owner, answered below (9.9.1) |

## What the references teach us

Public pages only. Nothing is copied.

- InfiniPaint (open source, GPL): a pan tool, zoom tool and rotate wheel sit in the toolbar, with
  rectangle and lasso select, a colour picker, shapes, canvas bookmarks and configurable
  shortcuts ([Flathub](https://flathub.org/apps/com.infinipaint.infinipaint), [LinuxLinks](https://www.linuxlinks.com/infinipaint-infinite-canvas-software/)).
  The reporter's pick for text. Lesson for us: a pan tool and a lasso belong in the tool tray,
  and every shortcut must be changeable. Both are in the plan.
- Figma's floating toolbar: users complain it covers the canvas and ask to move or dock it
  ([Figma forum](https://forum.figma.com/suggest-a-feature-11/allow-us-to-dock-move-the-new-ui3-toolbar-7861/index2.html)).
  Lesson: our island must be easy to get out of the way. Tab hides it, and its tray folds away.
- Miro splits chrome by job: a creation bar, a canvas control bar in the lower right, a
  collaboration bar in the upper right, and a main menu under the board name
  ([Miro help](https://help.miro.com/hc/articles/20967864443410)). Lesson: group controls by
  what they do. Ours: the island is "what I am doing", the right side of the title bar is
  "the file and the app".
- PureRef keeps its chrome to a minimum so the pictures win, and Milanote is praised for a clean
  canvas ([Fabric comparison](https://fabric.so/comparison/miro-vs-milanote)). Lesson: every pixel
  of chrome has to earn its place, so the second toolbar row goes.

Gabriel's other references were given in Discord and are not in the repo. When the owner pastes
them, each gets one paragraph here under the same headings.

## Layout, locked for 9.9.0 (all of it built and live-tested in beta.6)

```
+--------------------------------------------------------------------------------+
| logo  Board name ▾   undo redo          [island: Board Map | - 100% + | fit crop >] | New Open Import Save | ⚙ ? (A) | _ □ x |
+--------------------------------------------------------------------------------+
|rail|                                                                               |
|    |        rounded canvas with a thin soft margin                                |
|    |                                                                               |
```

- One title bar, no second toolbar row. That gives the canvas back about 40 px of height.
- Left: logo, board name, undo and redo.
- Middle: the island (built). Its tray slides out with `>`.
- Right: New, Open, Import, Save as small icon buttons with tooltips, then Settings, Help and the
  avatar, then the window buttons. Auto-hide toolbar and MoodLock keep working.
- The canvas is a rounded surface with a 6 px margin. The side panel keeps its place.
- Tab hides the title bar buttons, the island and the side panel together. Tab again brings them
  back. It is a registry action, so it is rebindable.
- Selection ring and handles keep their size on screen at any zoom.
- Search (`/` or `Ctrl+F`) slides down under the island, centred, 380 px wide, and slides away
  on close. It never covers the island.

## Motion, locked

One file of tokens, `src/motion.css`, used by everything that moves.

| Token | Value | Used for |
|---|---|---|
| `--motion-fast` | 140 ms | hover, press, tool highlight |
| `--motion-base` | 220 ms | tray slide, search drop, menus, overlays |
| `--motion-slow` | 320 ms | panel open and close, Tab hide |
| `--motion-ease` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | everything that arrives |
| `--motion-ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | everything that leaves |

Rules:
- Only `transform` and `opacity` animate, so nothing causes layout work on a big board.
- The Animations switch in Settings turns every token to 0 ms. Windows Reduce motion does the
  same when the switch is on its default, so a person who asked their OS for less motion gets it
  without hunting for a setting. The row stays called Animations (turn it off for no motion), so existing settings keep working.
- No animation ever delays an action. A click acts at once, and the motion plays around it.

## Tools in the island

Built: Select, New note, Add a picture, Pen, Highlighter, Line, Arrow, Rectangle, Ellipse, Eraser,
colour, Clean board. Next: Hand and Frame.

- Hand: drag pans, even over cards. `H` is taken by "Hide annotations", so the default is
  `Space` held (already works) and the tray button. The key is registered and rebindable.
- Frame: drag out a dashed box with a name on its top edge. Cards fully inside move with it.
  Resize and rename like a card. Saved with the board. Undo works.

## Selecting drawn shapes and annotations (asked, answered)

Today a stroke cannot be picked up. This is issue 39, and it is the next drawing step. The plan:

1. With the Select tool, a click on a stroke selects it (hit test on the stroke's path). Ctrl+click
   adds to the selection, and a box drag over strokes selects them.
2. Selected strokes show a bounding box. Drag moves them, Delete removes them, arrow keys nudge.
3. Move, delete and nudge are single undo steps. Strokes already save and undo as a whole.
4. The middle mouse button keeps panning. Selecting is the left button, as everywhere else.
5. It ships in 9.9.1 because it touches the pointer routing that the island change also touches,
   and one risky change per release is enough. Rotate (#38) and more shapes (#42) follow it.

## Launcher (the Home Screen)

Built today: Check for updates, What's new, Kanvaz Doctor, and a Start Menu shortcut named
Kanvaz Doctor that starts the app straight into the Doctor (`Kanvaz.exe --doctor`). The
installer audit checks that the shortcut exists and is removed on uninstall.

9.9.1 (design to lock first): a fuller Home Screen. Recent boards as large cards, starters,
tips, release notes, a plugins shelf. Not empty like a single list, not crowded. The owner will
lock it after 9.9.0.

## Test plan for today

1. Static: lint, validate, the Rust and installer audits.
2. Preview: island, tray, search position, title bar at 1280 and 900 px, Reduce motion on and off.
3. Real app in a scratch profile: draw, undo, Map and back, Doctor run and both repairs on a
   copy, rebind a key and restart, File buttons in the new place, search under the island, Tab.
4. Old board: open a board saved by 9.8.10 with strokes.
5. Installer audit in CI on the final beta, including the new shortcut.

## Release checklist for the owner

1. Read this page and lock or change the designs.
2. Try the final beta from the beta lab on your PC, including the clean-PC install.
3. Say "official". Then: merge `beta/9.9.0` into `main`, bump to 9.9.0, tag, wait for CI, check the
   assets, publish by hand.
4. Post the replies (Gabriel on 43, and the thanks) and update the guide pages' "Written for" lines.

## After 9.9.0 (not today)

- 9.9.1: default keys with the Kanvaz classic preset, select and move strokes, Home Screen redesign,
  per-card title bar and corner overrides, adjust picture.
- Marketing: a motion graphics reel and an ad built from real Kanvaz assets and screen captures,
  planned after every item above is done. Outline: a 20 second reel (drop, arrange, connect, draw,
  Map), one 6 second loop for each of the island, the Doctor and the setup window, a captioned
  version with no sound, 16:9 and 9:16 cuts. Real captures from the app only, no mock screens.
