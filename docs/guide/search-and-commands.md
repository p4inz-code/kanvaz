---
title: "Command Palette & Smart Search"
layout: default
description: "The Kanvaz command palette and Smart Search: find any card, board or action fast."
---

# Command palette & smart search

*Verified against Kanvaz v9.9.9.*

Two different ways to find things fast, one for actions, one for
content.

![The Command Palette listing available actions with their shortcuts](assets/command-palette.png)

## Command palette

`Ctrl+K` opens a fuzzy-searchable list of every registered action in
Kanvaz, core commands and anything a [plugin](plugins.html) registers
via `registerCommand`. It's reachable even while a text field is
focused, and works identically whether you're in Board or Map view.

Type to filter, arrow keys to navigate, Enter to run. Each result
shows its keyboard shortcut, if it has one. See
[Keyboard Shortcuts](shortcuts.html) for the full list.

## Card search

`/` or `Ctrl+F` opens the card search bar over whichever view is
active (Board or Map, it correctly targets the visible one rather
than a hidden overlay). Filters by card type via the type-filter
chips, and supports saved "smart folder" filters you can name and
reuse.

## Smart search

An optional, **off-by-default** on-device NLP search (toggle it in
[Settings](settings.html), Files and startup). Once enabled, it indexes
card text/tags/names with lemmatized matching, searching "running"
also finds "run" and "runs". And ranks results by relevance rather
than plain substring matching. It runs entirely on your machine, in a
background worker, and re-indexes as your board changes.

## Related

- [Keyboard Shortcuts](shortcuts.html): the complete key reference
- [Settings](settings.html): enabling Smart Search
- [Plugins](plugins.html): how a plugin adds its own palette commands
