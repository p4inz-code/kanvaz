# Plan for 9.9.2

*2026-12-06. Written after 9.9.1 shipped. Open issues checked on both repos: kanvaz #45, #44, #41, #38 and kanvaz-beta #4, #5, #1. No new issues since the 9.9.1 replies.*

## Why the Settings panel did not change in 9.9.1

The new Settings window (rail, search, live preview, "changed" tags, about 49 options in 10 groups) was in the list I moved to 9.9.2. 9.9.1 only touched the About window, error messages, drawing and the crop and frame fixes, so the Settings panel is still the 9.9.0 one. The drawing is approved (`demo/settings-9.9.1`) and the option list is written (`SETTINGS_CUSTOMIZATION_9.9.1.md`), but it was never built. The 9.9.1 options that do exist (arrow head and fill style) live in the drawing style bar, not in Settings.

## The work, in build order

| # | Item | Closes | Size | Beta |
|---|---|---|---|---|
| 1 | Settings window: rail, search with highlight, groups, live preview, "changed" tag and reset arrow, Reset all, Auto for grid and background colour. Title bar option (Show, Auto-hide, Remove) lives here | #44 | L | 1 |
| 2 | Title bar Remove: window buttons and Undo, Redo, Save, Open move into the side panel footer, a thin drag strip stays so the window can be moved | #44 | M | 1 |
| 3 | Rotate picture and file cards: handle, angle box in Properties, Shift snaps to 15 degrees, saved in the board, old Kanvaz reads the card unrotated. Crop, resize and export tested on rotated cards | #38 | L | 1 |
| 4 | Shapes: resize after rotate (counter-rotated handles) | beta #4 | M | 2 |
| 5 | Curved arrows with a bend handle | #45 | M | 2 |
| 6 | Radial right-click menu: the four chosen designs, three wheels, drag and drop slots, middle mouse and held key openers, list menu one Shift away | beta #5 | L | 2 |
| 7 | Rich text: styled runs and saving, the floating bar, lists and checklist, paste and old files | #41 | L | 3 |
| 8 | Frames that earn their place: wrap selection in a frame, colour, lock, fit, zoom to, export one frame, present frame by frame | owner | M | 3 |
| 9 | Home v3, the remaining screens, readability and accessible names pass | owner | L | 3 |

## How a beta goes out

`beta/9.9.2` branches from `main`. Each beta is built by the beta workflow (`gh workflow run beta-build.yml --ref beta/9.9.2 -f version=9.9.2-beta.1`), posted in the beta lab with a short list of what to try, and every item is tested live in the real app before the post. The beta after 3 becomes 9.9.2 only when the owner says "official".

## Honest risks

Rotation touches crop, resize, export and Map View at once. Rich text changes how text cards are saved, so it goes last and keeps old files readable. The Settings window is the biggest single screen, so it goes first and is checked at 1280 by 720.
