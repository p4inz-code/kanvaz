# Plan: audit every right-click action, and a size setting for the menu

Written 2026-12-08, after #55 (New text in the wheel did nothing). Nothing below is built yet unless it says so.

## Why an audit

The wheel picked its action through a list of names that said which actions may run on an empty board. New text was added to the wheel and to the library but not to that list, so the click closed the wheel and did nothing. The same mistake can hide anywhere an action is added in two places. The audit checks every slot by clicking it.

## What to check

| Menu | Slots to click | How |
|---|---|---|
| Wheel on an empty board | All 8 library actions for Board (New note, New text, New frame, Select all, Fit all, Undo, Map view, Search, Settings, Tidy up) | A live test opens the wheel, clicks each slot, and checks the result (a card, a mode, a window). |
| Wheel on a picture, note, frame and other card | Every slot of Actions, Arrange and Style for each card type | Same test, with one card of each type. |
| Wheel editor in Settings | Every library action can be put in a slot and runs from there | Put each action in slot 1, open the wheel, click it. |
| The list menu (the other right-click style) | Every entry, on the board and on each card type | Same idea, one entry at a time. |
| Both styles | Does each entry exist in both menus, or is the difference on purpose | Write the list down in `docs/guide`. |

Rule to add: one list of actions, used by both the library and the "may run here" check, so they cannot disagree again.

## Size setting

The wheel already has Wheel size, 80 to 130 percent, in Settings, Right-click menu. Planned:
1. Widen it to 60 to 180 percent, and keep the wheel inside the window at every size.
2. Add a size for the list menu (text and row height), so both styles can be made bigger for touch and high resolution screens.
3. A live test at the smallest and largest size, near each window edge.

## Order

1. Audit test and the single action list (a patch, 9.9.12).
2. Size ranges and the list menu size (same patch if it stays small).
3. Guide page for the right-click menu, with a table of every action.
