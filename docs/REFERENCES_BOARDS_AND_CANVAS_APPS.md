# What other boards and canvas apps teach us

*Research notes, 2026-12-05. Public pages only, nothing copied. Each entry says what to keep in
mind for Kanvaz, not what to imitate.*

## Reference boards

- BeeRef ([GitHub](https://github.com/rbreu/beeref), GPL-3.0, Mac, Windows and Linux): an open source
  answer to PureRef, built because the author wanted a free reference viewer. Its interface is
  deliberately minimal and stays out of the way while you work
  ([introduction](https://librearts.org/2021/07/introducing-beeref/)).
  For us: a reference board wins by getting out of the way. The island must fold away and Tab must
  hide everything.
- PureRef: drag images in, arrange, keep the window on top while you paint or model. Very little
  chrome. For us: keep "always on top" and MoodLock easy to reach.
- InfiniPaint ([Flathub](https://flathub.org/apps/com.infinipaint.infinipaint), GPL-3.0): pan, zoom
  and rotate tools sit in the toolbar, plus rectangle and lasso select, canvas bookmarks and
  configurable shortcuts. The reporter's reference for text. For us: lasso select and a rotate wheel
  are worth having, and bookmarks (which we have) should be easier to find.
- Milanote and Kinopio: boards for notes, images and links. Milanote is praised for being clean and
  polished ([comparison](https://fabric.so/comparison/miro-vs-milanote)). For us: a calm,
  low-density look, and room for text beside pictures.

## Canvas and whiteboard apps

- tldraw (SDK, React): a small toolbar of tools, a style panel that appears for the selected shape,
  and a very fast canvas. For us: one tray of tools, and a style panel that shows only what the
  selection can change.
- Excalidraw: hand-drawn feel, numbered tool keys (1 to 9 and 0), a library of shapes, and
  everything reachable from one toolbar. For us: the number-key idea for tools is familiar to its
  users, so the "Kanvaz standard" key preset keeps tool keys short and mnemonic.
- AFFiNE ([blog](https://affine.pro/blog/best-open-source-miro-alternatives), MPL-2.0): documents and
  an infinite "edgeless" canvas in one app. For us: a board can hold text as well as pictures, which
  is why rich text matters.
- Obsidian Canvas: cards that hold notes, files and links with connections. For us: our
  connections and Map View are already ahead here, and an Obsidian canvas export is a good later
  plugin.
- Miro splits its chrome by job (creation bar, canvas controls, main menu)
  ([help](https://help.miro.com/hc/articles/20967864443410)). It is also often called tool-heavy.
  For us: group by job, and never show more than a person needs.

## Home screens and file browsers

- Notion Home ([help](https://www.notion.com/help/home-and-my-tasks)): sections such as Recents and
  Favorites, customisable from a menu on each section, with navigation kept in the sidebar and
  content in the main area. For us: sidebar for places, main area for boards, and a "..." menu on
  each section to hide or reorder it.
- Figma files home ([overview](https://www.saasframe.io/examples/figma-files-home)): a Recents grid,
  quick-create buttons in the top bar, and a sidebar of Drafts and folders. Users asked for
  starred rows and a personal landing page because plain Recents overwhelmed some people
  ([forum](https://forum.figma.com/suggest-a-feature-11/feature-request-starred-projects-in-separate-rows-hiding-top-buttons-37506)).
  For us: a Starred row, and a short page. Five sections at most.
- Figma's floating toolbar: people ask to move or dock it
  ([forum](https://forum.figma.com/suggest-a-feature-11/allow-us-to-dock-move-the-new-ui3-toolbar-7861/index2.html)).
  For us: the island can fold, and a later setting can dock it to the top or bottom.

## What this settles

1. The Home Screen is a launcher: quick create, Continue, Recent boards, Starred, Templates, one
   news card. The sidebar holds places (Home, All boards, Starred, Templates, Plugins) and the
   status block (version, update check, Doctor, Help).
2. It stays simple. No section is required, and each can be hidden.
3. Tools live in one tray. Properties shows only what the selection can change.
4. Defaults follow what people already know, and every default is rebindable.

Gabriel's own references were given in Discord and are not in the repos. When they are pasted,
each gets an entry here.
