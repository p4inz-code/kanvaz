# 9.9.2 last steps (written 2026-12-06, for version 9.9.2)

The owner approved the previews in `demo/minor-screens`, `demo/home-splash` and `demo/animations` on 2026-12-06 and
asked for all of it before this release is pushed. The designs are locked. Changing one needs the owner's word.

## Locked designs

1. Home as a small window in the middle of the board (`demo/home-splash`): a slideshow of real app screenshots, New
   board and Recent boards columns, Open, Recover, What's new and Settings, and three small islands (Support P4inz,
   a tip, Don't show on start).
2. Properties laid out like Blender (`demo/minor-screens` 2b): collapsible panels, label on the left, joined X Y
   fields you drag, a Task tab strip. Layers and Tasks as island sections (same page, 2).
3. Six animations (`demo/animations`): press, task done, switch, card drop, panel unfold, tick sweep.
4. Cards with a slim bar, High contrast, depth pass, small link warning. Already built.

## Order of work

1. Animations: press and switch are global CSS, task done and the toast sweep are small JS hooks. Reduce motion
   stops all of them (rule 16).
2. Properties: restructure `properties.js` section helpers into collapsible panels with label and field rows.
3. Layers and Tasks: section islands, progress header, custom check boxes.
4. Home: replace the full-window Home with the small window, keep every action it already has, read recent boards
   from the real list, no sample data (rule 5).
5. Run lint, validate and every live test. Read the screens in the real app in Dark, Light and both High contrast.
6. Update CHANGELOG, guide and README. Then wait for the owner's word to push.

## Not included

First run, Recovery, Search results, Templates and Boards are not redrawn in 9.9.2. They keep the readability
floor and the ruler, and move to 9.9.3.
