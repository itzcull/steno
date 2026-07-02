# ADR-0013: Form fundamentals capture structure, never values

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0007, ADR-0008, ADR-0012

## Context

Form interactions are core behavioural signal — funnel progression, field hesitation,
abandonment all read from focus/change/submit sequences. But form fields hold exactly the
data an analytics SDK must not exfiltrate by default: emails, passwords, card numbers,
health details. An autocapture SDK that ships field values by default is a compliance
incident waiting for its first integrator; prior art (heatmap and session-replay tools)
treats value capture as a heavily-guarded opt-in for good reason.

Steno already has a designed channel for value-bearing analytics: `defineEvent()` with a
validated schema (ADR-0007/0008), where the developer names each field deliberately.

## Decision Drivers

- Privacy by default: an integrator composing form fundamentals must not be able to leak
  user-entered values by omission
- Behaviour analytics needs structure (which field, when, in what order), not content
- GDPR/PII exposure is asymmetric: missing signal is recoverable, leaked values are not
- A deliberate channel for values already exists (`defineEvent`), keeping capture and
  consent decisions at a named dispatch site

## Considered Options

- Structure-only capture: field identity and kind, never values
- Value capture behind redaction/allowlist options
- No form fundamentals at all

## Option Analysis

### Option 1: Structure-only (chosen)

Good:
- Safe by construction — there is no option that leaks a value
- Covers the derivations in view (hesitation, abandonment, funnel order) which need
  sequence and identity, not content

Bad:
- "Which plan did they pick" style questions need a `defineEvent` at the call site instead

### Option 2: Values behind redaction options

Good:
- Select/checkbox states are analytically useful and low-risk

Bad:
- Every allowlist is one refactor away from capturing a renamed password field; the unsafe
  path exists and defaults/documentation must permanently defend it

### Option 3: No form fundamentals

Good:
- Zero risk

Bad:
- Forfeits the highest-signal behaviour stream in most products; every integrator
  hand-rolls listeners and re-solves the same privacy question, without the SDK's defaults

## Decision

Form fundamentals capture structure, never values:

- `submit()` — emits `submit` with `{ method, action }`; the target is the form element.
  Captured in the capture phase, so SPA handlers that `preventDefault()` still register
  the attempt.
- `change()` — emits `change` with `{ name, kind }` where `kind` is the input's `type`
  (or `select`/`textarea`). No `value`, no `checked`, no option text — nothing user-entered.
- `focus()` — emits `focus`/`blur` (via bubbling `focusin`/`focusout`) with the focused
  element as target and an empty detail.

No keystroke fundamental exists. Value-bearing analytics goes through `defineEvent()`,
where the schema names every captured field and the dispatch is a deliberate line of code.

## Consequences

Positive:
- Composing every built-in interaction cannot leak user input; privacy review reduces to
  auditing the app's own `defineEvent` schemas

Negative:
- Choice analytics (selected plan, toggled setting) requires a custom event at the call site

Neutral:
- Field identity (`name`) is itself mildly sensitive metadata; integrators with strict
  regimes can omit `change()` from composition

## Confirmation

Behavioural tests type a value into a field, fire change, and assert the serialized event
contains no trace of the value. Review gate: no interaction in `src/` reads `.value`,
`.checked`, or key identity from keyboard events.

## Reevaluation Triggers

- Repeated integrator demand for select/checkbox state capture (would reopen option 2 as an
  explicit, documented opt-in)
- A derivation that demonstrably cannot work without value classes (e.g. "empty vs filled")
