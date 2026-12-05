# Issue watch

Checked 2026-12-05 19:17 IST (13:47 UTC). Repos: p4inz-code/kanvaz, p4inz-code/kanvaz-beta, p4inz-code/p4inz-code. No open pull requests anywhere.

## New items from others

1. [kanvaz#44](https://github.com/p4inz-code/kanvaz/issues/44) by gabrielcamilo0321 (Gabriel), opened 12:42 UTC, no comments yet. Feature request: an option to remove the title bar completely and move its buttons into the side panel. He says the title bar auto-hide is too slow and attached a video.
2. [kanvaz#43](https://github.com/p4inz-code/kanvaz/issues/43), new comment from Gabriel at 12:46 UTC, answering the beta.6 test build. He wants the Drag-zoom speed setting to be a slider instead of a menu, and the default to be faster.

## Draft replies

### kanvaz#44 (title bar)

Hey Gabriel, thanks for the video, that helps a lot. The slow auto-hide is the part that looks like a bug, so I'll check the delay first and see if it can be made quicker. A way to remove the title bar completely is a bigger change, because the window buttons (minimise, maximise, close) and the drag area live there, so moving everything into the side panel needs a design first. I'll keep it open and note it for the title bar work. Quick question: would you still want the window buttons somewhere, or do you run Kanvaz in a mode where you never use them?

*This is an automated reply written by Claude on behalf of the owner, not by the owner personally. He will read this thread too.*

### kanvaz#43 (slider and faster default)

Hey Gabriel, thanks for trying beta.6. Both points make sense: a slider fits a speed better than four fixed steps, and a faster default means nobody has to open Settings for it. I'll change the row to a slider and raise the default for the next test build, and I'll post here when it is up.

*This is an automated reply written by Claude on behalf of the owner, not by the owner personally. He will read this thread too.*

## Notes for the owner

- For #43: Settings, Drag-zoom speed is in 9.9.0 (CHANGELOG, 9.9.0 entry) and beta.6 is the latest test build. It is not a slider yet, so this is a code change, not just a reply. The latest public release is 9.8.10.
- For #44: nothing in CHANGELOG or git log covers removing the title bar or its auto-hide delay. 9.9.0 already slimmed the title bar to one row, so it is worth asking Gabriel which build the video was recorded on.
- Quiet since the last check: kanvaz #26, #38, #39, #41, #42 and kanvaz-beta #1, #2.
