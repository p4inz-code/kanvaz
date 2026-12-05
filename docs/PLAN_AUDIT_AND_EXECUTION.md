# Plan audit, and the plan ready to execute

*2026-12-05. Written for the owner. It does three jobs: it lists what is wrong or risky in the plans we
have, it lists every design that is not locked yet with the preview to open, and it gives the order in
which everything is built once the designs are locked. Nothing is built from this page until the owner
locks the designs.*

## Part 1: audit of the plans

### Problems found

| # | Finding | Why it matters | What we do |
|---|---|---|---|
| 1 | Seven planning documents overlap for 9.9.0 (`RELEASE_9.9.0_PLAN`, `MASTER_PLAN`, `FINAL_PLAN`, `LOCKED_PLAN`, `DESIGN_9.9.0_LOCK`, `QNA_9.9.0_FULL`, `NATIVE_ELEMENTS_PLAN`) | Someone can follow an old one | This page is the one to follow. The older ones get a "superseded by" line at the top |
| 2 | 9.9.0 keeps growing: the owner's eight steps, plus the Windows-parts list, plus the update card, plus the Doctor, plus Home | A release that never finishes is a risk, and testers cannot test a moving target | Scope freeze below. New ideas go to 9.9.1 unless the owner moves them |
| 3 | The custom dropdown, colour picker and hover hint are needed by almost every other step (Settings, the key preset row, the file window, the style bar) | Building those steps first would use Windows parts we then have to undo | The parts come first in the build order |
| 4 | The file window is large, and it touches file access, which is a safety area | A bug there can lose or overwrite a file | It gets its own beta, its own tests, and path checks in the main process. It is in 9.9.1 as the owner's list B says |
| 5 | Rich text is the biggest single piece and has the most unknowns (paste, undo, saving, old versions) | Easy to ship half done | It is built last in 9.9.0, in four small steps, each tested |
| 6 | Several designs have never been shown: file window, our own controls, style bar and selection, rich text bar, Doctor in the new language | The rule says design first | They are in the design lock board (Part 2) |
| 7 | The update flow is built but never ran against a real published update | The first real test would be the first real user | Test it on a beta pair before 9.9.0 is official (Part 3, step 3) |
| 8 | Performance has targets but no measurements | We cannot tell if we got faster | A baseline is measured first, before any speed work |
| 9 | Gabriel's own references are in Discord and not in the repo | The research is missing a voice we promised to include | The owner pastes them and they are added |
| 10 | Two commits sit only on the local branch, and `main` has a docs-only commit the branch does not have | Easy to lose or to conflict | Push the branch and merge `main` into it when the designs are locked |
| 11 | The 9.9.0 branch has 6 local commits not pushed | Same | Same |
| 12 | The "native element" check does not exist yet | New code can bring Windows parts back | The check is the first thing built in step 2 |

### Things that are fine

The order Ask, Design, Plan, Build is now a written rule. The contrast test and the design rules exist.
The installer audit runs on every Windows build. The Q&A has 57 questions with 20 answered and the rest
defaulted.

## Part 2: designs not locked yet, and where to see them

Run the preview server named `repo-root` and open the pages below. The first page holds six designs, each
with a Lock button, a "Needs changes" button, a note box, and one button that copies all your decisions as
one block of text to paste back.

| # | Design | Where | State |
|---|---|---|---|
| 1 | File window: Open, Import, Save | `demo/lock-board/index.html`, tab 1 | not locked |
| 2 | Our own controls: drop-down, switch, check box, number box, slider, hover hint, colour picker, message box, menu | same page, tab 2 | not locked |
| 3 | Update card and the Updating screen | same page, tab 3 (also built in the app) | not locked |
| 4 | Select, rotate, shapes and the style bar | same page, tab 4 | not locked |
| 5 | Rich text bar | same page, tab 5 | not locked |
| 6 | Doctor window in the new design language | same page, tab 6 | not locked |
| 7 | Home Screen | `demo/home-redesign/index.html` | not locked (v3, one sharp corner) |
| 8 | The island, tool tray, panels and themes | `demo/kanvaz-redesign/index.html` | partly built, not locked |
| 9 | Settings, simplified | not drawn yet | to be drawn after the owner locks 1 to 8 (drops in 9.9.1) |
| 10 | Type pair | not drawn yet | to be shown after the owner locks the rest |

## Part 3: the build order, ready to run

Every step ends with: lint, validate, a live test in the real app on a scratch profile, a guide change,
and a beta in the beta lab. Nothing is called done before that. "Gate" means the owner's lock.

Scope freeze for 9.9.0: steps 1 to 14 only. Anything new goes to 9.9.1.

| Step | Work | Gate | Size |
|---|---|---|---|
| 1 | Merge the local branch work safely: push `beta/9.9.0`, merge `main` into it | none | S |
| 2 | The native-element check in the tests, with the allowed list | none | S |
| 3 | Real update test on a beta pair (a lower and a higher version), including cancel, resume and restart | none | S |
| 4 | Our own hover hints: one shim replaces every native `title` (107) | design 2 | S |
| 5 | Our own drop-down, switch and check box, then replace the 15 and the native boxes | design 2 | M |
| 6 | Our own colour picker, replace the 8 | design 2 | M |
| 7 | Our own message and error boxes, replace the 3 | design 2 | S |
| 8 | Select and move strokes | design 4 | M |
| 9 | More shapes, fill and thickness, and the style bar | design 4 | S |
| 10 | Rotate cards and strokes | design 4 | M |
| 11 | Rich text, in four steps: styled runs and saving, the bar, lists, paste and old versions | design 5 | L |
| 12 | Default keys, the classic preset and the first-run switch | key table | M |
| 13 | Home Screen from the real board list | design 7 | M |
| 14 | Per-card title bar and corner overrides, adjust picture | owner's marks | M |

After 9.9.0 is official (9.9.1): the file window (design 1), number and slider boxes, scroll bars, the
floating panel layout, simplified Settings (design 9), the type pair, the performance baseline and
fixes, the stronger network helper, the bug hunt page, and the plugin API upgrade.

## Part 4: how a step is accepted

1. The owner locks its design on the board, or sends changes and we redraw.
2. The step is built and the checks above pass.
3. A beta goes up. The owner, then Gabriel and Rag, try it.
4. The owner says "go" for that step or sends fixes.
5. Only when every step is done does the owner say "official".

## Questions for the owner, in plain words

1. Is the freeze right: steps 1 to 14 in 9.9.0 and everything else in 9.9.1?
2. May the old planning documents get a short "superseded by this page" line at the top? (It changes only
   the first line of each.)
3. Do you want the update test (step 3) done before any design work starts? I suggest yes, because it
   is the part that could hurt real users the most.
EOF
python - <<'PYEOF'
import io
for n in ['RELEASE_9.9.0_PLAN','RELEASE_9.9.0_MASTER_PLAN','RELEASE_9.9.0_FINAL_PLAN']:
    pass
PYEOF
git add docs/PLAN_AUDIT_AND_EXECUTION.md demo/lock-board && git commit -q -m "Audit the plans, add the design lock board and the ready-to-run build order" && git log -1 --format='%h %s'