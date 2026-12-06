# 9.9.2 plan and status (written for version 9.9.2, updated 2026-12-06)

Nothing in 9.9.2 is pushed. The owner tests the build first. The last push was beta 1.

## Decisions the owner locked

- The look stays the hairline Kanvaz look, drawn as islands: one sharp corner, small shadows, strong dividers. The Apple style was tried and rejected.
- Previews were approved in `demo/minor-screens`, `demo/home-splash` and `demo/animations`.
- Translucency and frosted glass belong to the Theme Maker plugin. The app has a picture background only.
- No operating system parts, no sample data, no em dashes, text cannot be selected except errors and logs, every number box drags, reduce motion stops everything. These are rules 1 to 16 in `P4INZ_RULES.md`.

## Built and checked in the running app

| Area | State |
|---|---|
| Settings window, search, live changes, 65 settings | Built. Tested by `settings-live-test`, `settings-effects-live-test`, `settings-behaviour-live-test` (including saved to disk) and `settings-final-live-test` |
| Appearance: theme, high contrast, accent, text size 80 to 200, density, fonts and your own fonts, panel picture, task corner | Built and tested |
| Pen and touch, Pen tablet mode, suggestion when a pen is seen | Built. Tested with simulated pointers. Needs a real tablet |
| Profiles: colour or picture, optional PIN, switch with a reload, export and import | Built and tested |
| Plugins screen with smart search, filters and sort | Built |
| Radial right-click menu | Built and tested |
| Rich text for notes and text cards | Built and tested |
| Home window (slideshow, New board, Recent boards, actions, three islands) | Built and tested |
| 21 templates with frames, Start here note, starter tasks | Built and tested (`templates-live-test`, `npm run validate` 5n2l) |
| Properties, Layers, Tasks as islands, with the Card, Layers, Tasks tab strip | Built and tested (`panels-live-test`). Looked at in dark, light and high contrast light |
| Six animations | Built. Reduce motion test passes |
| Island that moves, Tab hides every panel, links ask first, number boxes drag | Built and tested |
| Rotate every card, curved arrows, remove the title bar | Built and tested (`issues-live-test`) |
| Slim card bar, depth pass, island chrome | Built |

## The five open issues

| Issue | State |
|---|---|
| 47 Ctrl and scroll zoom speed | Fixed, tested with simulated wheel events. Not tried on a Linux wheel |
| 45 More arrow options | Heads, head size, fill and curved arrows built and tested |
| 44 Remove the title bar | Built. Auto-hide is now quick (180 ms, no extra wait) |
| 41 Rich text | Built and tested |
| 38 Rotate elements | Built. A real bug was found and fixed: the handle did nothing when its icon was grabbed |

## Not in 9.9.2

First run is restyled, but Recovery, Search results, Templates and Boards panels only inherit the new look and are not redrawn. Plugin permission and Shortcuts are not redrawn. These move to 9.9.3. A real preview picture for each template is also 9.9.3.

## Still to do before any push

1. Run every live test once more on the final build (the owner asked for no live tests for now).
2. Look at Home, Properties, Layers and Tasks in Light and in both high contrast themes.
3. Re-measure zoom on a 250 card board after the shadow pause.
4. Installer audit on a clean Windows user (the release build does this).
5. The owner passes it and says so. Only then: version bump to 9.9.2, tag, draft, installers, publish.
