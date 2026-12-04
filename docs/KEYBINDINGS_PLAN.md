# Keyboard help and rebindable shortcuts

*Status: the #30 help button shipped in 9.8.8. Rebindable shortcuts (#31) are built on the beta/9.9.0 branch: the registry, the dispatcher, Map View, Scratch Board and the Settings editor.
still planned for 9.9.0 and not started. This is the plan the owner asked for
after issues #30 and #31.*

## What ships

Two related changes, one release:

1. A visible help button in the titlebar, next to the account button. It opens
   the existing Keyboard Shortcuts overlay. Issue #30. Shipped in 9.8.8. `F1`
   waits for the keymap below, so 9.8.8 does not add another hardcoded key.
2. Every app keyboard action becomes rebindable from Settings, with conflict
   detection, per-row reset and reset all. Issue #31. Still planned.

## Why they belong together

The help screen and the Command Palette already show shortcut labels, but those
labels are hand-written copies. Once bindings can change, every copy would go
stale. The help button is also the discoverability fix for the same screen, so
shipping it with a static label while the bindings are about to move would mean
touching the same UI twice.

## The one rule

There is one registry of actions, one default per action, and one live binding
per action. The dispatcher, the help overlay, the Command Palette and Settings
all read that registry. No second list of keys.

## Scope

Rebindable means every action the app itself dispatches:

- File: save, save as, open, search, Command Palette, Home Screen.
- View: undo, redo, select all, group, ungroup, layers, theme, help, settings,
  side panel open/close, previous and next section, About, Isolate, Map View,
  box-select, Escape, zoom reset, zoom in, zoom out, fit, zoom to selection.
- Bookmarks: save and recall slots 1 to 9.
- Cards: delete, duplicate, pin, annotate, hide annotations, connections,
  properties.
- Nudge: 1 px and 10 px in four directions, as separate actions so every key
  stays rebindable.
- Map View: Escape, reset, inspector, fit selection, fit all, cluster, delete
  connections.
- Scratch Board: select and the seven tools.
- Presentation Mode: leave, previous, next.
- MoodLock: leave, previous, next, zoom reset, fit, zoom in, zoom out.
- Titlebar help: `F1` is a second way to open the same overlay, not a separate
  action.

Not rebindable, because the operating system or the browser owns them:

- Text editing: `Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `Ctrl+Z` inside a text field,
  arrow keys inside a text field, and selection while typing.
- `Space` + drag to pan, mouse gestures, and scroll to zoom.
- Native dialog keys such as `Enter`, `Escape` and `Tab` while a dialog has
  focus.

The help page says this plainly instead of implying that literally every key on
the keyboard can move.

## Data and matching

- `settings.keybindings` is an object keyed by action id, for example
  `{"core.saveBoard": "Ctrl+Shift+S"}`. Missing ids use the default, so no
  migration is needed.
- A binding is written in one canonical form: `Ctrl`, `Alt`, `Shift`, then the
  key. `Ctrl` means Cmd on macOS, as everywhere else in the app.
- Matching compares the key case-insensitively and compares the real modifier
  booleans, so Caps Lock cannot break Save. Punctuation that needs Shift to
  type, such as `?` and `+`, is matched without demanding Shift.
- `Backspace` is treated as `Delete` for the delete action. `+` and `=` are the
  same zoom-in key; `-` and `_` are the same zoom-out key.
- A held key repeats only for nudge actions. Everything else ignores key
  repeat, as it does today.

## Conflicts

Every action has a scope: always, global, card, map, scratch, presentation or
moodlock.

- Two actions in the same scope cannot share a binding. The Settings row refuses
  the change and names the action already using it.
- A cross-scope duplicate is a warning, not a block, because some defaults are
  deliberately shared: `F` fits in Board View and Map View, `Escape` closes in
  both. The user should be able to keep that shape if they want it.
- Reset one row and Reset all are both required. Reset all clears
  `settings.keybindings` and returns every default.
- The defaults themselves must stay unique within each scope. The test suite
  enforces that.

## UI

The existing Settings panel is 260 px wide. The shortcut editor is a new
section at the end of Settings, not a second window:

- A heading, a short line explaining click-to-rebind, and a Reset all button.
- One collapsible group per action group. Each row has the action label, a key
  button, and a Reset button that only appears when the row differs from its
  default.
- Clicking a key button changes it to "Press keys...". The next key combination
  is captured. `Escape` cancels capture without closing Settings. Modifier-only
  presses are ignored.
- A captured conflict shows an inline message and keeps capture open, so the
  user can try another combination without starting over.
- The help overlay gets a Customize button that opens Settings and scrolls to
  this section.

The titlebar help button is a small `?` next to the account button, with the
tooltip "Keyboard shortcuts (?)". `F1` does the same thing. The button is not
added to the Home Screen in this release.

## Acceptance

- Every action in the registry is listed in Settings and in the help overlay.
- Rebind Save to `Ctrl+Shift+S`, restart, and it still works. The Command
  Palette and help overlay show the new key.
- Rebinding one half of a cross-scope pair does not silently break the other.
- A same-scope conflict is refused with the other action named.
- Reset row and Reset all return exactly the defaults.
- Typing in a note never triggers a bare-key action, including after a rebind.
- Map View, Scratch Board, Presentation Mode and MoodLock use their own scoped
  bindings, not the Board defaults.
- `Escape` still closes the help overlay, Settings, menus and capture mode.
- `npm run validate` includes a keymap test that proves default uniqueness,
  canonical parsing, Caps Lock matching, shift punctuation, conflict detection,
  rebind and reset.

## Hard gate

No 9.9.0 push or tag until all of these are true:

1. The keymap test is in `npm run validate` and green.
2. The help button and `F1` open the overlay.
3. Every action in the registry can be rebound and reset.
4. The Command Palette and help overlay read live bindings, with no hardcoded
   shortcut label left in either.
5. The text-field guard still wins over every bare-key action.

If any of those is not true, the release waits. The owner asked for rebinding
before any release push, so this is a blocker, not a stretch goal.

## Work order

1. Registry and matcher, with the Node test. No UI.
2. Rewrite `src/shortcuts.js` to dispatch by action id. Keep the current guards
   in the same order: presentation, MoodLock, text fields, map, scratch, board,
   card.
3. Move the Scratch `V` and `1` to `7` listeners out of `canvas.js` into the
   registry.
4. Map View and the Command Palette read the registry.
5. Help overlay reads the registry, gets the guide link and Customize button.
6. Titlebar help button and `F1`.
7. Settings editor, capture mode, conflicts, resets.
8. Full hand test on Windows at 100% and 125% scaling.

## Open questions

1. Should a cross-scope warning offer "rebind and clear the other" in one click,
   or only name the other action? Proposed: name it first, add the one-click
   swap only if testing shows people get stuck.
2. Should `F1` be a second fixed alias or a rebindable second slot? Proposed:
   fixed alias, because the issue asked for F1 and a second slot doubles the UI.
