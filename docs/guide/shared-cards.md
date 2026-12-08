---
title: "Shared Cards"
layout: default
description: "Shared cards in Kanvaz: reuse one card across several boards and keep them in sync."
---

# Shared cards

*Verified against Kanvaz v9.9.9.*

A Shared Card is the same card, live-linked across multiple boards in
the same `.kanvaz` file, edit it in one place, the change shows up
everywhere it's shared. Useful for a reference asset (a color palette,
a hero shot, a spec sheet) that's relevant to more than one board
without keeping duplicate copies in sync by hand.

## Sharing a card

Right-click a card → **Share to Board…**, pick the target board. The
card gets a visible "shared" badge on every board it's linked from.
Sharing to the board you are on, or to a board that does not exist, is refused and Kanvaz says why.

## Unlinking

Right-click a shared card → **Unlink** turns it back into its own
independent copy on that board only, other boards it's still shared
with are unaffected.

## How it's stored

The shared content is kept once, at the file level. Each board holds a small copy that points to it and has its own position, so moving a shared card on one board does not move it on another. Only the content is linked. When the last board that uses a shared card removes it, the shared content is deleted too.

## Related

- [Board View](board-view.html): cards in general
- [MCP Bridge](mcp-bridge.html): `shareCardToBoard`/`unlinkSharedCard`
  are exposed as MCP tools too
