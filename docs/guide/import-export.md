---
title: "Import & Export"
layout: default
description: "Import images, PureRef boards and more into Kanvaz, and export a board as PNG, JPEG, WEBP, BMP or PDF."
---

# Import & export

*Verified against Kanvaz v9.8.8.*

Every way media gets onto a Kanvaz board, and every way it comes back
out.

## Getting media in

| Method | What it does |
|---|---|
| Drag and drop | Drop any supported file straight onto the canvas, lands as a card at the drop point |
| Ctrl+V (paste) | Pastes an image from your clipboard as an image card. Pasted text becomes a note, and a pasted web address becomes a link card. A PureRef file copied in a file manager imports as a PureRef board. |
| Import → PureRef file (.pur) | Migrates an existing PureRef board, every image becomes its own Kanvaz card, laid out to match the original positions. Runs off the main thread (a worker), so it stays responsive even on a board with hundreds of images. GIF, JPEG and PNG pictures keep their real ends, and GIFs stay GIFs. If a file cannot be read in full, Kanvaz tries a salvage reader and, when that fails too, shows a failure window with a report you can send. |
| "Open with Kanvaz" | Any file type Kanvaz registers itself for (see [Media Previews](media-previews.html)) can be opened directly from your OS file manager or command line |
| Right-click → Add | Text note, color swatch, or URL reference, cards that don't come from a file |

## Getting media out

### Export as image

<figure class="shot"><img src="assets/export.png" alt="The Export as dialog with format, quality and size options" loading="lazy"><figcaption>Export as: pick PNG, JPEG, WEBP or BMP, the quality and the scale.</figcaption></figure>

Right-click a selection of image/GIF/video cards → **Export as…**.
Each card is re-encoded independently into its own file. This is
distinct from a board screenshot; it's a genuine format converter for
material you've already collected, so you never need to visit an
external site to convert a file.

| Format | Notes |
|---|---|
| PNG | Lossless, default |
| JPEG | Lossy, adjustable quality |
| WEBP | Lossy, adjustable quality |
| BMP | Uncompressed 24-bit, hand-rolled encoder (added by direct request, Chromium's canvas API doesn't produce BMP natively) |

A video card's export is explicitly labeled "current frame", Kanvaz
has no video encoder, so this always exports a still, never the clip.

Exporting a single card opens a save dialog; exporting several opens a
batch save (pick a folder, get one file per card).

### Export a board or selection as PDF

Right-click the canvas and choose **Export board as PDF**, or select two or more cards and choose **Export selection as PDF**. You get one page the size of the picture, holding a picture of the board, so it looks the same as the PNG and JPEG exports. It is not editable text.

### Export a profile

See [Profiles](profiles.html): a whole profile (settings, recent list,
recovery data) exports as a portable `.kanvazprofile` file.

### Export a template

See [Templates](templates.html), a saved template exports as a
`.kanvaztemplate` file you can hand to someone else.

## Related

- [Media Previews](media-previews.html): every file type Kanvaz can open and preview
- [Templates](templates.html): starting from a curated layout instead of importing your own files
- [MCP Bridge](mcp-bridge.html): an AI assistant can call `createCard` directly, another path media can enter a board
