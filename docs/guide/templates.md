---
title: "Templates"
layout: default
description: "Kanvaz templates: start a board from a built-in layout or save your own."
---

# Templates

*Verified against Kanvaz v9.9.16.*

Three ways to start from an existing layout instead of a blank board:
built-in templates, your own saved templates, and community templates, the last two both via the official **Template Maker** plugin.

## The Templates page

Templates have a page of their own. Open it from **All templates** on the Home window, from the **Template** button in the Boards panel, or from the Boards page. Each template is a small picture of its real layout, with its name and card count. Type in the search box to find one by name or by who it is for. **All**, **Yours** and **Starter** narrow the list.

Click a template to read who it is for, how long it takes and what it gives you. **Use template** (or a double-click) starts a new board from it. **Delete** shows up for your own templates only. **Save this board as a template** keeps the board you are on, with a name and an optional line about what it is for. Escape closes the page.

## Built-in templates

<figure class="shot"><img src="assets/home.png" alt="The Home window showing the Start from a template row" loading="lazy"><figcaption>Templates appear on the Home window, under Start from a template.</figcaption></figure>

21 starter boards, reachable from the Home window (the first few are listed under New board, and **All templates** opens the rest):

Filmmaking, Game Art, Mood Board, VFX (Beginner, Intermediate, Professional Pipeline), Game Dev, Music Production,
Animation Pipeline, Photography and Concept Art, Architecture and Product Design, UI/UX Design, Branding and Identity,
Character Design, and new in 9.9.2: 3D Asset (Blender), Storyboard, Illustration and Comics, Motion Graphics, Client
Review, Study and Research, and Video and Content Creator.

Every template has the same four things, so you can start working in a minute:

- A **Start here** note that says what the board is for and what to do first.
- **Frames** for each part of the job, with a short guide note inside that tells you what belongs there.
- A **starter checklist** that lands in your Tasks panel, added to the tasks you already have.
- Links between the notes that show how the board flows. Colour cards come with the ones that need a palette.

The gallery also says who each template is for, how experienced you need to be, and how long it takes to set up.

## Your own templates (Template Maker plugin)

The official **Template Maker** plugin (see [Plugins](plugins.html) for
installing it) adds a Settings panel with:

| Action | What it does |
|---|---|
| Save current board as template | Snapshots every card on the current board into a named, locally-stored template |
| My templates → Insert | Adds a saved template's cards onto the current board, offset so repeated inserts don't stack |
| My templates → Export… | Saves a template as a portable `.kanvaztemplate` file to hand to someone else |
| My templates → Rename / Delete | Inline rename (no native dialog), delete with confirmation |
| Import Template… | Loads a `.kanvaztemplate` file someone sent you |

Templates are stored as plain JSON. The same card-array shape the
plugin's own `getCards()` API returns, so there's no invented file
format to reverse-engineer.

## Community templates

The same panel's **Browse** button fetches a catalog from Kanvaz's own
GitHub repository (`community-templates/`), the only network call
this plugin ever makes, and only when you explicitly click it.
Installing one both inserts it immediately and saves a local copy, so
reusing it later never needs the network again.

## Related

- [Plugins](plugins.html): installing/enabling Template Maker
- [Import & Export](import-export.html): other ways media gets onto a board
