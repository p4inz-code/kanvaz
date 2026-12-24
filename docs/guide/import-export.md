---
title: "Import & Export"
layout: default
description: "Import images, PureRef boards and more into Kanvaz, and export a board as PNG, JPEG, WEBP, BMP or PDF."
---

# Import & export

*Verified against Kanvaz v9.9.9. The Export window section describes the build after v9.9.18, not released yet.*

Every way media gets onto a Kanvaz board, and every way it comes back
out.

## Getting media in

| Method | What it does |
|---|---|
| Drag and drop | Drop any supported file straight onto the canvas, lands as a card at the drop point |
| Ctrl+V (paste) | Pastes an image from your clipboard as an image card. Pasted text becomes a note, and a pasted web address becomes a link card. A PureRef file copied in a file manager imports as a PureRef board. |
| Import → PureRef file (.pur) | Migrates an existing PureRef board, every picture becomes its own card with its name, placed where it was on the PureRef board. GIFs stay GIFs. It runs in the background, so Kanvaz stays responsive even with hundreds of pictures. Rotation, text notes and pen strokes are not imported yet. If a file cannot be read in full, Kanvaz lays the pictures out in a grid, and if that fails too it shows a window with a report you can send. |
| "Open with Kanvaz" | Any file type Kanvaz registers itself for (see [Media Previews](media-previews.html)) can be opened directly from your OS file manager or command line |
| Right-click → Add | Text note, color swatch, or URL reference, cards that don't come from a file |

## Getting media out

### Export as image

<figure class="shot"><img src="assets/export.png" alt="The Export as dialog with format, quality and size options" loading="lazy"><figcaption>Export as: pick PNG, JPEG, WEBP or BMP, the quality and the scale.</figcaption></figure>

Right-click a selection of image/GIF/video cards → **Export as…**.
Each card is re-encoded independently into its own file. This is
not a board screenshot. It converts the pictures you have already
collected, so you never need an outside site to change a file format.

| Format | Notes |
|---|---|
| PNG | Lossless, default |
| JPEG | Lossy, adjustable quality |
| WEBP | Lossy, adjustable quality |
| BMP | Uncompressed 24-bit |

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

## The Export window

Open it with the Export button on the side bar (above Settings), with **Export board…** on the right-click menu, or from the right-click wheel.

Pick a format (PNG, JPEG, WebP, PDF, SVG, ICO or BMP), then the area: the whole board, the selected cards, or the part you are looking at. Set the size as a multiple from 0.5 to 8 (the longest side stops at 4096 pixels). The window shows the exact pixel size before you save. A selection export leaves drawings out.

The background can be the board colour, a colour you pick, or none. None works for PNG, WebP, SVG and ICO. Note and card text turns black or white so it can be read on the background.

In an SVG, cards are shapes, text stays text, pictures are stored inside the file, and board drawings go in as one picture. An ICO holds one square picture for each icon size you tick.

**Advanced** folds out with the arrow. It shows only what the chosen format can use: padding around the board, quality for JPEG, WebP and PDF, colour depth (32, 24 or 8 bit for PNG, 24 or 8 bit for BMP), icon sizes, drawings on or off, and greyscale.
