# 9.9.18 built, waiting for live tests, and where Kanvaz can be simpler

Written 2026-12-22. The owner passed the previews for #66, #69 and #74 and asked for them to be built, then said to stay static (no live windows) while he uses the PC. This page says what is built, what has and has not been checked, and what could be simpler.

## Built, tested live and shipped in 9.9.18 (2026-12-23)

The table below was written before the live tests ran. All of it has since been checked in the running app: `bindings-arrows-live-test.js`, `export-wheel-live-test.js` and screenshots. The one thing not clicked through is the system save window.

### As it stood before the tests

| Issue | What was built | Checked so far | Still to check live |
|---|---|---|---|
| 66 | Pan, zoom and box-select gestures are captured by pressing them (modifiers, any mouse button, or a held key). `src/mouse-binding.js`, a capture box in Settings, the wheel steps aside for a bound mouse button. Old saved values still work. | Unit test `test/mouse-binding-test.js` (7 groups) in `npm run validate`. Lint. Settings model test. | Capture box in the real Settings window, a held key panning, Alt plus right-button not opening the wheel, the clash question. Test written: `bindings-arrows-live-test.js`, not run. |
| 74 | A selected arrow shows three handles (start, end, middle) and no box or turn handle. Shift on an end keeps 15 degree steps. Shift on the middle makes it straight. | Lint. Read through twice. | Everything. Same test file. |
| 69 | A real Export window: format (PNG, JPEG, WebP, PDF), area (whole board, selection, view), size as a multiple, board colour behind or transparent, a picture of the area and the exact pixel size. The wheel action and a new list menu entry open it. | Lint, validate. | Everything, including a real export from each area. `export-wheel-live-test.js` is rewritten for it, not run. |


Decisions made while building, so the owner can change them:
- A key can be held with a mouse button. A key that is also a shortcut still runs its shortcut. The clash check only looks at the other mouse gestures. Reason: the shortcut table lives inside `shortcuts.js` and is not shared.
- The Export window keeps the quick PNG, JPEG and PDF entries in the list menu next to the new one.
- Selection export leaves drawings out, because drawings cannot be selected together with cards.
- Size is capped at 8 times and 4096 pixels on the long side, as the old export was.

## Where it can be simpler

Each item has the plan. Marked R is the recommended first.

1. R: One way to run the live tests. Today each run is a hand-made loop. `npm run live` now does it, on fresh profiles, cleans up by process id. It needs one real run to prove it.
2. R: Settings has one drawing path for everything. The Keys, Plugins and Advanced groups still use the old renderer. Finishing them removes a whole second renderer and its styles.
3. Two controls for one thing: "Left-drag zooms" is a switch and "Zoom gesture" is a gesture. Make the gesture the only control (Off means off) and drop the switch.
4. Menus drift apart. The list menu and the wheel are written twice, and the export items already differed. One action list feeding both would make that impossible.
5. The Boards panel list and the Boards page show the same thing. Keep the panel as a three-line switcher and send everything else to the page.
6. Home, Templates and the Boards page are three doors to starting a board. Keep the doors, but one place that knows how (`useTemplate`, `newBoard`) so they never differ.
7. Dialogs: strip for questions, window for forms. Write that rule in `docs/DESIGN_RULES.md` and move the last old centred dialogs onto it.
8. Guide pages: 21 are stamped "Verified against v9.9.9". Either re-read them against the app each release or drop the stamp from pages that never change. Today the stamp says more than we know.

## Open questions for the owner

- Should a held key also stop its own shortcut while it is bound to a gesture (for example hold Q to pan and the wheel shortcut Q does nothing)? Recommended: yes, as it is what people expect.
- Should the Export window remember the last format and area? Recommended: remember the format, not the area.
- Which of the simplicity items goes first? Recommended: 1, then 2.
