# ADR-0011: Derived behaviours composed from captured event streams

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0003, ADR-0009, ADR-0010, ADR-0012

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

Derived behaviours are interactions that observe the tracker's captured event stream
rather than the raw DOM. Two additive contract changes carry the design:

- `InteractionContext` gains `observe(listener)`: it subscribes the listener to every
  event the tracker captures — fundamentals and derived alike, timestamp and context
  already stamped — and returns an unsubscribe. Recognizers filter by `type`.
- `Interaction` gains optional `requires`: names of interactions that must be composed
  alongside it. `defineTracker` validates the composition and throws a descriptive error
  when a requirement is missing — at definition time, the earliest moment the composition
  is known.

Fan-out order guarantees subscribers receive a fundamental before any event derived from
it: `emit` delivers to subscribers first, then to observers.

```ts
const tracker = defineTracker({
  interactions: [
    click(),
    rageClick({ clicks: 3, within: 800 }),   // derives from captured click events
  ],
})

// a derived event:
// {
//   type: 'rage-click',
//   target,                      // the hammered element (live, for realtime consumers)
//   timestamp,                   // completion time
//   detail: {
//     clicks: 3,
//     duration: 620,             // computed features
//     evidence: [...],           // serialized snapshots of the constituent clicks
//   },
//   context: { ... },            // stamped like any event (ADR-0009)
// }
```

Boundaries: evidence snapshots embed in **serialized form** (`serializeInteractionEvent`)
so derived events stay transport-safe; every derivation bounds its own window by count and
age; `rageClick` ships with this acceptance — drag/flick follow on the pointer fundamental
(ADR-0012).

## Consequences

Positive:
- Higher-order behaviours compose, test, and transport exactly like fundamentals

Negative:
- The contract grows (`observe` on `InteractionContext`, `requires` on `Interaction`) —
  both additive; existing interactions are unaffected
- `requires` catches absence, not misconfiguration: a derivation needing
  `pointer({ moves: true })` can only require `pointer` — option-level needs remain
  documentation

Neutral:
- Recognition thresholds (what counts as a rage click) become tunable factory options with
  opinionated defaults

## Candidate Derivations

With the fundamental catalogue in place (`click`, `pointer`, `scroll`, `submit`, `change`,
`focus` — ADR-0012/0013), these are the derivations the fundamentals were shaped to feed.
`rageClick` ships with this ADR's acceptance; the rest stay deferred. Each is listed with
the stream it would observe and the pattern it would recognize.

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

`rageClick` is the first implementation: it needs only `click`, one window, and one
threshold, so it exercises every resolved question below with minimal recognizer logic.
`deadClick` is blocked on a fundamental that can observe page response (mutation or
navigation) and is listed to record that gap.

## Resolved Questions

- **Dependencies**: declared — `requires: ['click']`, validated by `defineTracker`, which
  throws a descriptive error. Emitting nothing when the feed is absent hides the
  misconfiguration until dashboards come up empty; embedding a private fundamental source
  reintroduces the duplicate capture that Option 2 was rejected for. Declared names keep
  validation pure and SSR-safe.
- **Visibility**: raw fundamentals always reach subscribers; there is no feed-only marking.
  Filtering is a one-line consumer concern in `subscribe` or the transport's `serialize`;
  two classes of events complicate the model for speculative bandwidth savings.
- **Snapshot form**: serialized only, via `serializeInteractionEvent`. Live events in
  `detail` would retain DOM references inside delivered events and break transport safety;
  realtime consumers already get the live element as the derived event's own `target`.
  Evidence entries are the `SerializedInteractionEvent` shape consumers already know — each
  carries its own context snapshot; shape consistency wins over deduplication.
- **Event shape**: computed features stay inside `detail`. `InteractionEvent` remains the
  uniform envelope for every event kind; first-class derived-only fields would force
  nullable fields onto fundamentals or fork the type.
- **Window bounds**: per-derivation count+age caps enforced by each recognizer. A global
  snapshot budget is speculative machinery; `rageClick`'s buffer is bounded by its own
  window and threshold.
- **Vocabulary**: "derived behaviours" in documentation ("gesture" excludes rage clicks
  and hesitation; "pattern" says nothing). Factories are named for the behaviour
  (`rageClick()`); event types are kebab-case (`rage-click`), the convention ADR-0012 set.

## Confirmation

Behavioural tests assert: a derivation composed with its fundamental emits the higher-order
event after its constituent events; composing a derivation without its requirement throws
at `defineTracker`; evidence survives `JSON.stringify` round-trips; derivations do not
duplicate across stop/start cycles.

## Reevaluation Triggers

- A recognizer that cannot be expressed over captured events (needs raw DOM timing or
  passive listeners at capture) — would reopen option 2 for that case
- Demand for cross-tracker or offline pattern recognition
- Field demand for feed-only fundamentals (would reopen visibility marking)
- A derivation whose window cannot be bounded locally (would reopen a global budget)
- Evidence payload bloat in practice (would reopen slimming snapshot entries)

## Links

- Rage click prior art: https://posthog.com/docs/product-analytics/autocapture#rageclicks
