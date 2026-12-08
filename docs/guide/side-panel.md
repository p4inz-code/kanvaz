---
title: "Side Panel"
layout: default
description: "The Kanvaz side panel: layers, properties and the task tracker beside your board."
---

# Side panel

*Verified against Kanvaz v9.9.9.*

The left rail is the home for everything that isn't the canvas itself, three sections and the gear. Each section opens from its own rail icon or a shortcut, and the panel remembers the one you last had open.

| Section | Rail icon | Shortcut |
|---|---|---|
| Properties | sliders | `E` (with a card selected) |
| Layers | stacked squares | `Shift+L` |
| Tasks | checkbox | none (rail icon only) |
| Settings window | gear | `S` |

`Insert` toggles the whole panel open/closed (remembering the last
section); `PageUp`/`PageDown` cycle between sections while it's open.

## Properties

Everything about the selected card: transform (X/Y/W/H), layer
controls (opacity, bring-to-front/send-to-back), tags, its internal
ID, and, for text cards, font size and color. The **Custom
Properties** section at the bottom is free-form key/value storage for
whatever your workflow needs (artist, source, shot number, license,
anything).

![The Properties panel for a selected text card](assets/properties-panel.png)

The panel is laid out like Blender's Properties: Location, Size and Rotation each sit in one joined box (X over Y, W over H). Drag any number to change it. Info shows the type, the size and the card's ID. Sections fold with the arrow beside their name.


## Layers

Every card on the board, top to bottom by z-order, with per-row star
(favorite/pin), lock, and visibility toggles. Click a row to select
that card on the canvas.

![The Layers panel listing every card on the demo board](assets/layers-panel.png)

## Tasks

A checklist for the whole file, see [Task Tracker](task-tracker.html) for the
full guide, including subtasks and progress tracking.

## Settings

The gear opens the Settings window. See [Settings](settings.html) for every option.

## Related

- [Board View](board-view.html): the canvas these panels operate on
- [Keyboard Shortcuts](shortcuts.html): the complete key reference
