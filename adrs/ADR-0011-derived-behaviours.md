# ADR-0011: Derived behaviours composed from captured event streams

## Status

Proposed

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: Low (concept under iteration)
- Related: ADR-0003, ADR-0009, ADR-0010

## Context

Fundamental interactions capture atomic facts: a click happened, a touch moved. Product
analytics wants higher-order behaviours — a *drag*, a *flick*, a *rage click*, a
*hesitation* — which are not single DOM events but recognized patterns over sequences of
atomic events: counts within timing windows, velocities over trajectories, repetition on a
target. The design question is where pattern recognition lives and what it consumes.

The framing for Steno: derived behaviours accumulate *snapshots* of fundamental events
(clicks, touches) in a bounded window and, when a pattern completes, emit a higher-order
event that carries both computed features (duration, distance, velocity, count) and the
snapshot of its evidence.

## Decision Drivers

- One composition vocabulary: integrators should compose `rageClick()` exactly like `click()` (ADR-0003)
- Fundamentals should be captured and normalized once, not re-implemented per behaviour
- Pattern logic over event data (not raw DOM) is deterministic and testable by feeding
  event sequences — no browser needed for the recognizer itself
- Derived events must flow through the same pipeline: context stamping (ADR-0009) and
  transport serialization (ADR-0010) must apply unchanged
- Realtime consumers exist (rage click → live support prompt), ruling out
  derive-later-in-the-warehouse as the only answer
- Sliding windows over high-frequency streams (pointermove/touchmove) need memory bounds

## Considered Options

- Derived behaviours as stream-observing interactions (recommended direction)
- Each derived behaviour as a standalone raw-DOM interaction
- Post-hoc derivation outside the SDK (backend sessionization)
- A separate stream-operator layer between tracker and subscribers (RxJS-style)

## Option Analysis

### Option 1: Stream-observing interactions (recommended)

Extend `InteractionContext` with the ability to observe already-captured events, e.g.
`setup({ root, emit, observe })` where `observe(listener)` subscribes to the tracker's
internal stream and returns an unsubscribe. A derived interaction ignores `root`, observes
fundamentals, keeps a bounded snapshot window, and `emit`s the higher-order event.

Good:
- Everything remains an `Interaction`: same factory pattern, same composition, same
  lifecycle, same emit pipeline (context/transport apply for free)
- Fundamentals normalized once; N derivations share one capture layer
- Recognizers are functions over event sequences — unit-testable without DOM

Bad:
- Derived interactions depend on fundamentals being composed (dependency question below)
- One contract addition (`observe`) that all interaction authors see

### Option 2: Standalone raw-DOM interactions

`rageClick()` attaches its own click listeners and keeps private state — the existing
contract already permits this (ADR-0003 anticipated stateful gestures).

Good:
- Zero contract change; self-contained, no dependency question

Bad:
- Every behaviour re-listens and re-normalizes raw DOM; N behaviours × M fundamental
  streams of duplicate listener work
- Evidence snapshots are ad-hoc shapes, not the captured events integrators already know
- Recognizer tests require DOM event simulation instead of plain event sequences

### Option 3: Post-hoc derivation (warehouse)

Good:
- Zero client cost; patterns revisable retroactively over historical data

Bad:
- No realtime reaction; every consumer re-implements sessionization
- Does not preclude option 1 — teams can still derive downstream; this is a non-answer for
  the SDK itself

### Option 4: Separate stream-operator layer

Good:
- Maximum expressive power (windowing, debounce, combinators)

Bad:
- A second composition vocabulary alongside interactions; integrators learn two systems
- Operator libraries are exactly the dependency weight ADR-0002 excludes

## Decision

Direction (proposed for iteration): derived behaviours are interactions that observe the
tracker's captured event stream rather than the raw DOM.

Sketch:

```ts
const tracker = defineTracker({
  interactions: [
    click(),
    rageClick({ clicks: 3, within: 800 }),   // derives from captured click events
    // future, once pointer/touch fundamentals land:
    // drag({ minDistance: 8 }), flick({ minVelocity: 0.5 }),
  ],
})

// a derived event:
// {
//   type: 'rage-click',
//   target,                      // the hammered element
//   timestamp,                   // completion time
//   detail: {
//     count: 3,
//     duration: 620,             // computed features
//     snapshot: [...],           // serialized evidence: the constituent click events
//   },
//   context: { ... },            // stamped like any event (ADR-0009)
// }
```

Boundaries so far: evidence snapshots embed in **serialized form** (reusing ADR-0010's
`serializeInteractionEvent`) so derived events stay transport-safe; windows are bounded by
both count and age with per-derivation defaults; `rageClick` is the first candidate since
`click()` exists — drag/flick wait on pointer/touch fundamentals.

## Consequences

Positive:
- Higher-order behaviours compose, test, and transport exactly like fundamentals

Negative:
- The `Interaction` contract grows (`observe`) — a public-contract change for all authors
- Derived quality depends on which fundamentals are composed and their options

Neutral:
- Recognition thresholds (what counts as a rage click) become tunable factory options with
  opinionated defaults

## Candidate Derivations (implementation deferred)

With the fundamental catalogue in place (`click`, `pointer`, `scroll`, `submit`, `change`,
`focus` — ADR-0012/0013), these are the derivations the fundamentals were shaped to feed.
None is implemented; each is listed with the stream it would observe and the pattern it
would recognize.

| Candidate | Observes | Pattern |
| --- | --- | --- |
| `rageClick()` | `click` | ≥N clicks on the same target within a window — frustration |
| `drag()` | `pointer` (moves on) | down → movement beyond a distance threshold → up; reports distance, duration, path extent |
| `flick()` | `pointer` (moves on) | a short drag released at high velocity; reports direction and velocity |
| `multiTouch()` | `pointer` | ≥2 concurrent `pointerId`s with `pointerType: 'touch'` |
| `pinch()` / `spread()` | `pointer` (moves on) | two concurrent touch pointers with converging/diverging separation |
| `hesitation()` | `focus`, `change` | long focus dwell on a field without a change — friction |
| `formAbandonment()` | `focus`, `change`, `submit` | field engagement on a form that never submits before focus leaves it |
| `readingDepth()` | `scroll` | max depth reached and dwell per depth band — read vs skim |
| `scrollThrash()` | `scroll` | rapid direction reversals — searching without finding |
| `deadClick()` | `click` + a future mutation/navigation fundamental | click with no observable page response |

`rageClick` remains the first implementation candidate: it needs only `click`, one window,
and one threshold, so it exercises every open question below with minimal recognizer logic.
`deadClick` is blocked on a fundamental that can observe page response (mutation or
navigation) and is listed to record that gap.

## Open Questions (iterate before acceptance)

- **Dependencies**: if `rageClick()` needs `click()` composed, do we (a) document it and
  emit nothing when absent, (b) declare `requires: ['click']` and fail fast at
  `defineTracker`, or (c) let derived factories embed their own private fundamental source?
- **Visibility**: when a fundamental is composed only to feed a derivation, should its own
  events still reach subscribers, or does something like `click({ internal: true })` mark
  feed-only interactions?
- **Snapshot form**: serialized evidence (recommended, transport-safe) vs live events
  (subscribers could inspect elements) vs both behind an option?
- **Event shape**: do derived events warrant first-class `startTimestamp`/`duration`
  fields, or do computed features stay inside `detail`?
- **Window bounds**: are count+age caps per derivation enough, or does the tracker need a
  global snapshot budget?
- **Vocabulary**: "derived behaviours" vs "gestures" vs "patterns" — naming for factories,
  docs, and event `type` conventions (e.g. `rage-click` kebab-case like other types?)

## Reevaluation Triggers

- A recognizer that cannot be expressed over captured events (needs raw DOM timing or
  passive listeners at capture) — would reopen option 2 for that case
- Demand for cross-tracker or offline pattern recognition

## Links

- Rage click prior art: https://posthog.com/docs/product-analytics/autocapture#rageclicks
