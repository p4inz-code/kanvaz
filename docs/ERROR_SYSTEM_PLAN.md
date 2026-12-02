# Error and debug system — refinement plan

*Plan only. Companion to `docs/PLAN_2026-12-02_AUDIT_AND_PR_QUEUE.md` (A6, A12).*

The catalogue is already better than most desktop apps: coded errors, an action
for every code, a session log, OS-error classification, and both global handlers
routed through the same path. This plan is about the last mile — making an error
something a user can quote, dismiss, and recover from.

---

## 1. What exists today

- `src/errors.js`: `ERROR_CODES` E001–E999 (16 codes), `ERROR_INFO` with
  message + action per code, `recordError` into a 25-entry session log,
  `classifyError` for ENOSPC/EACCES/EBUSY/ENOENT/JSON, `handle(key, detail,
  silent)` → toast `CODE: message action — detail(≤160 chars)` + `console.error`,
  `init()` wiring `window.onerror` and `unhandledrejection`.
- `src/app-ui.js:40 toast()`: bottom-centre stack, icon per type, error toasts
  stay ~4× longer, close button, hover pauses the timer.
- `src/ui.js:553` folds `getRecentErrors()` into the *Export debug info* bundle.
- Silent errors are still recorded — a deliberate and good decision.

## 2. Gaps, in order of user pain

| # | Gap | Effect today |
|---|---|---|
| E1 | No stable error id | A report says "E999"; nothing correlates the toast, console and log line |
| E2 | No copy button | User screenshots a toast instead of pasting text |
| E3 | No dedupe | A board with 12 broken images can emit 12 near-identical toasts |
| E4 | No stack cap | Long failures can push the toast column past the window |
| E5 | Debug export is buried | Settings → Advanced → Export debug info, three levels down |
| E6 | Detail is truncated at 160 chars | The useful part is often the path, which sits at the end |
| E7 | No retry affordance | "Media failed to load" offers no *Retry* even when it is safe |
| E8 | No documentation link | Codes exist but are not described anywhere the user can reach |
| E9 | Silent errors are invisible | Recorded, but nothing surfaces them after the fact |

## 3. Plan

### Error1 — One shape for every error
`handle()` returns `{ id, code, message, action, detail, severity, time,
context }`. `id` is a short session-scoped value (`E007-3f2a`) derived from the
counter, not a hash — it only has to be unique within a run and stable enough to
quote. Console line prints the same id first.

Cost: localised to `errors.js` plus its callers that read the return value.

### Error2 — Severity, not just colour
Three levels with explicit behaviour:

- `info` — logged, no toast (e.g. a relink that recovered on retry).
- `warning` — toast, auto-dismiss, no action button.
- `error` — toast with **Copy** and **Details**, stays until dismissed.
- `fatal` — dialog, not a toast (board failed to load, core IPC gone).

Map every code to a default severity in `ERROR_INFO`; callers may override. This
immediately fixes E7-adjacent spam because media failures land at `warning`.

### Error3 — Copy and details
Error toasts get two small buttons: **Copy** (id + code + message + action +
detail + app version) and **Details** (opens the same text in the existing
prompt/dialog surface rather than a new window). Copy uses the clipboard path the
app already has; no new IPC.

### Error4 — Dedupe and cap
- Identical `code` + `detail` inside a 2 s window increments a counter on the
  existing toast (`Media failed to load ×4`) instead of stacking a new one.
- Cap the visible stack at 3; extra toasts wait in a queue and surface as the
  older ones dismiss. `#toast-container` already uses `flex-direction: column`,
  so this is bookkeeping, not layout.

### Error5 — Debug bundle reachable at the point of failure
The Details dialog ends with *Export debug info* (the existing `ui.js` builder)
and *Open logs folder*. Keep the Settings → Advanced entry too; this is an
addition, not a move.

### Error6 — Detail strategy
Raise the cap to 400 chars, but truncate from the **middle** (`head … tail`) so
paths and file names survive. Prefer a `detail.summary` field when the caller has
one; fall back to the string.

### Error7 — Retry where it is provably safe
Only three call sites: media load (re-run the same loader), board load (re-read
the file), plugin load (re-import the entry). Retry re-enters the same handler
and is offered only when a `retryable: true` flag is set on the failure. Nothing
destructive is ever retried automatically.

### Error8 — Codes documented
One page in `docs/guide/` listing every code with its message, action, and the
severity mapping. The toast links to it only if the app can open it offline from
the packaged guide — otherwise the page exists for support, and the toast shows
the code alone. (Decide when implementing; do not add a network dependency.)

### Error9 — Silent errors surface eventually
If any silent error was recorded during a session, the status bar's save
indicator gains a small count badge; clicking it opens the same Details dialog
with the session log. No popup, no interruption — just not invisible.

## 4. Tests to add (extend `test/`)

- `error-shape-test.js`: every `ERROR_CODES` key has an `ERROR_INFO` entry, a
  severity, and a non-empty action; `handle()` returns the documented shape.
- Dedupe: two identical handles inside the window produce one toast and a count.
- Cap: enqueue 10, assert at most 3 mounted and the rest queued in order.
- Truncation: a 900-char detail keeps both ends and stays under the limit.
- Classifier: the five OS error shapes still map correctly after the severity
  table lands.

## 5. Effort / risk

S–M overall. All of it lives in `errors.js`, `app-ui.js` toast, and one CSS
block; no data-model change, no migration. Risk is almost entirely visual
(toast sizing), so verify with the two existing error paths (broken media,
corrupt board) rather than inventing new ones.

## 6. Not in scope

- Crash reporting/telemetry — the app is offline by design.
- Log rotation or on-disk logs beyond `crash-log.js`'s existing behaviour.
- Localisation of error text.
