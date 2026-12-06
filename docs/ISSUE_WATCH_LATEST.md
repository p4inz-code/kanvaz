# Issue watch

Run: 2026-12-06 18:42 UTC (window: last 4 hours)
Repos checked: p4inz-code/kanvaz, p4inz-code/kanvaz-beta, p4inz-code/p4inz-code. No open pull requests anywhere.

## New items

1. [kanvaz#48](https://github.com/p4inz-code/kanvaz/issues/48), "[Bug] Pureref Import failure (Kanvas cannot read this layout yet)", opened 18:20 UTC by ggm3166-source. No comments yet. Not a listed contributor.

Updates in the window on #47 and #45 were your own replies (16:33 and 16:35 UTC). No new comments from anyone else. kanvaz-beta #4 and #5 had no activity in the window.

## Draft reply for #48

Reporter: ggm3166-source. Kanvaz 9.9.1, PureRef 2.1.4, Windows 11. They say a `.pur` import (right-click Import, Ctrl+C / Ctrl+V, and PureRef's copy as a file) gives one flat PNG instead of separate cards, and GIFs stop moving. Boards from 1.7 MB to 500 MB, with or without text or GIFs.

Status: not fixed. CHANGELOG 9.8.5 added the grid fallback message and the E006 skip, but both were for files that import as a grid or fail, not for a flat image. This report looks different: one merged picture. Two likely causes to check: PureRef 2.1.4 may write a newer layout the importer does not read, and the Ctrl+C / Ctrl+V route may be pasting a bitmap that PureRef puts on the clipboard (which would be a flat image by design, and the same for the "copy as a file" route if it hands over a rendered image). Neither is confirmed, and I have not seen their file.

What the owner should do: ask for a small `.pur` that fails (a few images and one GIF is enough), plus Settings, Developer, Export debug info. Try the same file in 9.9.1 with the import menu only, to separate the importer from the clipboard path. Do not promise a fix date.

Draft:

> Hi, thanks for the clear report and the screenshots. This is not fixed yet, and I want to be straight about that.
>
> What you describe (one flat picture instead of separate cards, GIFs not moving) is different from the earlier PureRef problems we fixed, which were about boards landing in a grid or failing outright. So I think this is a new case, and I suspect PureRef 2.1.4 saves its layout in a way Kanvaz does not read yet. Copy and paste is a separate matter: PureRef can put just a flat image on the clipboard, so that route may never give separate cards.
>
> Could you attach a small `.pur` file that fails? A few images and one GIF is plenty, and you can strip anything private. If you can, also add the debug info from Settings, Developer, Export debug info. With a real file I can see what the importer is skipping instead of guessing.
>
> I will post here once I know more.
>
> *This is an automated reply written by Claude on behalf of the owner, not by the owner personally. He will read this thread too.*
