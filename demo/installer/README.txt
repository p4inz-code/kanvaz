KANVAZ INSTALLER, LAUNCHER AND DOCTOR: LOCKED DESIGN v5.2
=========================================================
For designers and contributors. From Atharva.

HOW TO OPEN IT
--------------
Double-click  Kanvaz-Installer-Demo.html

That is the whole demo. It is one file. It needs no install, no internet and no
server, and the fonts, logo, icons and the real Kanvaz screenshots are inside it.
You can even open it straight from the zip. Use a current Chrome, Edge or Safari
(Firefox 128 or newer also works).

THIS DESIGN IS LOCKED
---------------------
Porcelain (the light palette) is the chosen look and the window is rounded. Please
do not propose a new colour palette or a square frame. Everything else is open for
review: layout, hierarchy, copy, spacing, motion and typography.

WHAT IT IS
----------
One window that does three jobs: install Kanvaz, launch it, and check it with the
Doctor. There is also an uninstall flow and a first-run screen. Nothing installs or
is removed. Every number, path and result is a mock value.

THE FIVE WINDOWS
----------------
Use the bar above the window, or press the number keys:
  1  Setup       Install, Installing, Done
  2  Launcher    Version, update check, recent boards
  3  Doctor      Six checks, one warning you can clean up
  4  Uninstall   Remove, Removing, Done
  5  First run   Pick a theme, two switches, start

KEYS
----
  Enter    Runs the main button of the window. It never fires a destructive
           button such as Remove.
  Esc      Cancel, Keep Kanvaz or Skip. Closes the Help menu first if it is open.
  Tab      Moves focus. Shift+Tab goes back.
  Space    Flips a switch or a checkbox when it has focus.
  1 to 5   Jump between the five windows (preview only, not a product key).

CHANGES IN v5.2 (from Rag's review)
-----------------------------------
- The Change button on Setup now looks like a button (outlined, with a hover state). Text
  links elsewhere have a clearer underline.
- Launcher: recent boards can be shown as a list or a grid (toggle at the top right).
- Launcher: a "Start from a template" row, using real Kanvaz templates (Mood board,
  Branding and identity, UI and UX design, Filmmaking, and 10 more behind "All 14").

THINGS TO TRY
-------------
- Setup: press Enter, then watch the board on the left. Cards arrive, snap to
  alignment guides, connect with wires, then get selected. Set the speed to Fast
  if you do not want to wait.
- Move the pointer over the board. The ruler markers and the Pos readout follow it.
  It copies the status bar of the real Kanvaz app.
- Doctor: press Enter to run the checks, then Clean up on the warning.
- Launcher: switch recent boards between list and grid, click a template, Check updates.
  Help opens a small menu of support routes.
- First run: pick Dark, Light or Match Windows. The board swaps in the matching
  real screenshots.

WHAT WE WOULD LIKE YOU TO REVIEW
--------------------------------
1. Hierarchy. Is it obvious what the one main action is on every screen?
2. Simplicity. What can go? Setup is three pages, with the options on the first.
3. The board animation. Does it feel designed, or like a template?
4. The step strip (01 Install, 02 Installing, 03 Done), the rulers and the status bar.
5. Copy. Anything too long, too cold or unclear? We write plainly on purpose.
6. Credit and licence line at the bottom of every screen. Too much, too little?
7. Type: Familjen Grotesk with IBM Plex Mono. Does it feel right for Kanvaz?

SEND FEEDBACK
-------------
Anything works: annotated screenshots, a voice note, a list. Say what you would
change and what you would leave alone. If you redesign a screen, send an image or a
Figma link and we will rebuild it in this demo.

WHAT IS IN THE ZIP
------------------
Kanvaz-Installer-Demo.html   the demo (open this)
README.txt                   this file
DESIGN_SPEC.txt              colours, type, spacing, motion, states and copy
LICENSES.txt                 licences for everything inside
source/                      readable source. _src.html is the page, build.py makes
                             the single file (needs Python and the Pillow library)

WHAT HAS BEEN CHECKED
---------------------
- Opens from a plain file with images, fonts and animation working.
- No script errors across all five windows.
- Enter, Esc, Tab, Space and 1 to 5 all do what is described above.
- Every button and picture has a name for screen readers.
- Text contrast is at least 4.5 to 1 against its background.
- Motion respects the system reduced-motion setting.
Not checked yet: a real Windows build, high-DPI scaling, windows narrower than
1000 pixels, and Firefox older than 128.

DECISIONS MADE (not for the designer to reopen)
-----------------------------------------------
- Porcelain palette, rounded window.
- The rounded window is built as a custom setup window (route C).
- Support email: atharva.patil.cg@gmail.com. The Email button opens a prefilled message.
- Code signing waits until the project is funded, so the Windows "unknown publisher"
  note stays on the first page for now.
- Everything the demo shows is embedded in the one HTML file: fonts, icons, logo, four
  real screenshots and the real card-creation GIF (used as a thumbnail in the Launcher).
- Links open the real pages (see media/MEDIA_AND_LINKS.txt).
