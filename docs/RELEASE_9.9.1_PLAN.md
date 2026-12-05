# Kanvaz 9.9.1 plan

*2026-12-05. Written for 9.9.1, which follows 9.9.0 (published today). It is the last major release of
this month: polish, new features and fixes. The owner decided the points below in chat.*

## Decided

| # | Decision | Detail |
|---|---|---|
| 1 | Settings is a full window | Not the side strip. Category rail on the left, a summary then foldable groups in the middle, search that filters and highlights, a live preview on the right. Draft: tab 9 of `demo/lock-board/index.html`. It takes the folding sections and summary-first idea from the OutlineDesk panel and keeps the Kanvaz look (one sharp corner, tick scales). |
| 2 | Rich text matches the approved design | Tab 7 of the lock board, same to same: a floating bar over the selection with a style list, font list, size as a drag-label box, bold, italic, underline, strike, colour, highlight, align, bullets, numbers, checklist, link, clear. The card stores styled text and keeps the plain text. |
| 3 | Rotating picture cards | Drag handle and an angle box, Shift snaps to 15 degrees, same as drawn shapes. Closes issue 38. |
| 4 | Title bar option | Show, auto-hide or remove, buttons move to the side panel. Closes issue 44. |
| 5 | Default key set and the Kanvaz classic preset | Planned since 9.9.0. |
| 6 | Guide and README | Updated for every change, with new screenshots taken from the real app. No video: video comes once everything planned is done. |
| 7 | Shape fixes from beta lab issue 4 | Resize a shape after it is rotated, a fill colour separate from the outline, and a fill opacity setting. |
| 8 | Arrow options (issue 45) | Head size and thickness apart from the line, head shapes (open, sharp filled triangle, dot, none), then curved arrows with a bend handle. Head options first. |
| 9 | Frames | Fix the rename overlap, then make frames useful: wrap selection, colour and tint, lock, fit, zoom to, export one frame, present by frame. |
| 10 | Crop keeps the picture in place (issue 46) | Cropping from the left or top must not move the picture. Plus width and height boxes in the crop dialog. |
| 11 | Radial right-click menu and a tidy island | A customisable circular menu (design from `demo/radial-menu`), and icons for custom island tools instead of cut-off text. |
| 12 | Tool number keys 1 to 8 | Key 8 picks Triangle, then Diamond and Star. All rebindable. |
| 13 | Settings catalogue | About 49 options in 10 groups, see `SETTINGS_CUSTOMIZATION_9.9.1.md`. |
| 14 | Audits first | The build has many new parts, so audits and testing come before the 9.9.1 tag. The checklist in `docs/AUDIT_BEFORE_9.9.0_FINAL.md` is reused. |

## From the screen audit

The small safe fixes, the Settings window, Home v3, the icon and corner pass, and the installer work are in `docs/AUDIT_SCREENS_2026-12-05.md` with sizes. Owner answers: blue accent stays in light theme, Home shows the last board with a greeting only on the first visit, the installer gets a light and a dark version.

## Order

1. Fix what the 9.9.0 testers find (first, always).
2. Settings window (design locked first by the owner).
3. Rotate picture cards.
4. Title bar option.
5. Rich text in four steps: styled runs and saving, the bar, lists and checklist, paste and old versions.
6. Key set and classic preset.
7. Guide, README, new screenshots, changelog.
8. Audit, beta pair to testers, owner's clean install test, then official.

## Open questions

1. Should Settings open from the rail icon only, or also replace the side panel entry? Suggested: both, the icon opens the full window.
2. Should the drawing tools get their own Settings group? Suggested: yes, called Drawing.
