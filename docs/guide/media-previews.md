---
title: "Media Previews"
layout: default
description: "How Kanvaz previews video, audio, 3D models, PDFs and animated images inside cards."
---

# Media previews

*Verified against Kanvaz v9.9.9.*

What Kanvaz can open and show a real preview of, instead of a plain file icon. It can also register itself with your system, so you can open these files straight into Kanvaz ("Open with Kanvaz").

## Natively previewed formats

| Category | Formats |
|---|---|
| Image | JPG, JPEG, PNG, BMP, WEBP |
| Animated GIF | GIF |
| Video | MP4, WEBM, MOV, MKV, AVI, inline scrubbable player |
| Audio | MP3, WAV, OGG, M4A, with a waveform preview |
| 3D Model | GLB, GLTF, OBJ, FBX, STL, PLY, VOX, USD/USDA/USDC/USDZ |
| Blender File | `.blend`, Kanvaz uses a local Blender install to export a real thumbnail, if it finds one |
| PDF Document | PDF, page-by-page preview |
| Adobe File | PSD, PSB, AI, XD, INDD, INDT |
| HDR/EXR Image | Radiance `.hdr`/`.pic`, OpenEXR `.exr`, tone-mapped preview (not color-managed); some EXR compression methods aren't decoded yet |
| Krita File | `.kra`, reads the whole-canvas PNG Krita itself saves inside the file, not a per-layer thumbnail |

## 3D model modes

3D cards have 13 render modes: Shaded, Clay, Normals, Matcap, Wireframe, Wire on Shaded, Normal Map, UV Grid, Roughness, Metalness, Occlusion, Albedo and Alpha. Switching modes never changes the model's own material.

## Preview quality

Rendering for 3D/PDF/Adobe previews has a Low/Medium/High setting
(see [Settings](settings.html)): pixel ratio, DPI, and max texture size
all climb together from Low to High. A card can also override the
global setting individually.

## What's deliberately not previewed

Formats without a real, trustworthy path to a preview stay as a
generic labeled file-reference card instead of guessing:
ZBrush `.ztl`, Houdini `.hip`/`.hipnc`, Cinema 4D `.c4d`, Maya
`.ma`/`.mb`, Clip Studio `.clip`, Procreate `.procreate`. None of
these have a headless/command-line export path the way `.blend` does
through a local Blender install, so Kanvaz doesn't claim to open them
at the OS level, a labeled file card is still fully usable (name,
tags, connections, notes all work), it just won't show a thumbnail.

## Related

- [Import & Export](import-export.html): how these files get onto a board
- [Board View](board-view.html): card types in general
