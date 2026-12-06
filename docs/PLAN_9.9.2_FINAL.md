# 9.9.2 plan: what is built, what is left, and how it gets checked

*2026-12-06. Nothing from this plan is pushed. The owner passes it first. The last push was beta 1 (settings window, remove the title bar, rotate cards), already in the beta lab.*

## Built on the local branch, tested in the running app

Settings window with a rail, sections, strong search, live changes, Reset all. Appearance: theme, accent, text size 80 to 200 percent, density (Compact, Comfortable, Large for touch and pen), interface, card and number fonts, your own font files, a picture, GIF or video behind the panels with dim, blur, tint and an automatic readability check. Install tools: this install, Repair, open the install folder, open settings and logs, reinstall, uninstall. Curved arrows, arrow heads, fill colour and opacity, resize after rotate, rotate cards, remove the title bar. About trimmed to Kanvaz only, with hover animation and the download bar. Text protection across the whole interface, with fields, logs and error messages still selectable. Tests: settings model and search (in `npm run validate`), a live Settings test, crop, errors copy.

## Open fixes the owner listed

| Item | State |
|---|---|
| Home Screen from the profile menu | Found a real bug when the title bar is removed: the menu was squashed to 94 px so its items fell off the screen. Fixed. Needs a pass on the owner's machine |
| Icons too small with the title bar removed | Fixed: 36 by 34 px buttons, 18 px icons |
| S key focused the search box | Fixed: search opens only with `/` or Ctrl+F |
| About: no version badge, no tester or developer names, hover animation | Done |
| Profiles refined | Designed in `demo/apple-feel`, not built |
| Apple, Figma and Notion feel for every screen | Designed for Settings, Pen and touch, Plugins, Profiles and About. The rest follow after the owner approves |

## Owner decisions, 2026-12-06

- Look: replace the current hairline look with the Apple, Figma and Notion feel, keeping Kanvaz's own marks. Frosted glass and translucency are Theme Maker plugin features, with only the picture background in the app.
- Profiles: switch without restart (plugins reload and Kanvaz says so), picture or colour and name, own look per profile, optional PIN that is off by default.
- Pen tablet mode in Settings, with Large density, touch gestures, pen pressure, pen button and eraser end.
- Plugins screen: official, installed from a file and a community list online, with sort, filters and smart search that runs on this computer with no AI model.
- Home: restyle only, same layout and behaviour.
- No push until the owner passes the whole release.

## Status, end of 2026-12-06 (local, not pushed, not run in the app since the owner asked for no live tests)

Built: Settings window and every group, text size 200, fonts, panel background, install tools, pen and touch, Plugins screen with smart search, rich text, radial menu, profile colour and PIN with switch by reload, text protection, curved arrows, rotation, remove title bar, a 12 px readability floor on older screens and a ruler on Home. Tests that run without a screen are in `npm run validate`. Live tests (`docs/handoff-assets/cdp/*-live-test.js`) exist for settings, settings effects, rich text and pen and touch, and still need a run. Not done: a full redraw of Home and of First run, Export, Recovery, Crop, Command palette and Search in the new look (they got the readability floor and the ruler only), and the final audit with the five skills.

## Still to build, in this order

1. Apple feel applied to the shell: panels, rail, menus, dialogs, island. Kanvaz keeps its purple accent, the logo and the square top-left corner on board cards. Translucency and frosted glass stay a Theme Maker plugin feature, with only the picture background in the app.
2. Pen and touch group in Settings: one Pen tablet mode switch, Large density, two-finger pan, pinch zoom, two-finger tap undo, press and hold for the right-click menu, pen pressure for thickness, pressure curve, pen side button, eraser end. Needs a real tablet to test, so the owner tests it.
3. Profiles: switch without restart, picture or colour and name, a look of its own per profile, optional PIN (off by default, stored hashed, local only), export and import.
4. Plugins screen: sort, filters (installed, updates, type, official, community), smart search that understands what a plugin does.
5. Radial right-click menu, rich text, Home v3, and the remaining redrawn screens.

## How it is checked before any push

Five skills only, run against the real app: `better-accessibility`, `better-layout`, `better-typography`, `better-ui`, `ui-ux-pro-max`.

1. Every screen opened in dark and light at 1280 by 720 and at 1920 by 1080, in Compact, Comfortable and Large, at text size 100 and 200.
2. Measured, not eyeballed: no text under 12 px, text contrast 4.5 to 1 or better, controls at least 24 px (40 px in Large), nothing clipped or overflowing, a visible focus ring on every control, a name on every control.
3. Keyboard only: Tab reaches everything, Esc closes, focus returns.
4. A live test per screen (like `settings-live-test.js`) that drives each control and checks the app really changed.
5. Error paths: a missing font file, a bad background file, a file over the limit, a full disk, a locked file. Every message read aloud.
6. Save, quit, reopen: every setting comes back. Old settings files open without losing anything.
7. Installer: install, repair, uninstall, on a clean Windows user, before any release.
8. The owner passes it, says so, and only then does anything get pushed.

## Research notes (how the references are built)

Apple System Settings: a sidebar of groups, a search that filters the sidebar and the page, rows grouped in rounded inset lists, one control per row at the right edge, a short grey sentence under the name. Figma: a quiet inspector with small numeric fields you can drag. Notion: plain lists, one filter row of chips above the content, search that also looks at descriptions. The preview in `demo/apple-feel` follows those three.
