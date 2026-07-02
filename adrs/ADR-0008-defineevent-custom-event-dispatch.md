# ADR-0008: defineEvent() factory with DOM CustomEvent transport

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: Medium
- Related: ADR-0003, ADR-0004, ADR-0007

## Context

Beyond automatically captured DOM interactions, applications have domain events — "signup
completed", "plan upgraded" — that only application code can name and time. Developers need
to define these events once (with a schema, ADR-0007) and dispatch them from anywhere in
their codebase, without threading a tracker instance through every call site.

Two architectural constraints already govern this feature: the library holds no module-level
state (ADR-0004), and capture behaviour is composed as interaction middleware (ADR-0003).
The design question is how a dispatch call site, which knows nothing about trackers, reaches
the tracker's subscribers.

## Decision Drivers

- Defined events must be importable values; dispatch sites must not import the tracker
- No module-level registry inside the library (ADR-0004); multiple SDK copies on one page
  (micro-frontends) must not break delivery
- Trackers must opt in to custom events the same way they opt in to clicks (ADR-0003)
- Dispatch payloads are typed by, and validated against, the event's schema (ADR-0007)

## Considered Options

- `defineEvent()` factory dispatching DOM CustomEvents, captured by a `customEvents()` interaction
- Module-level event bus connecting definitions to trackers
- `tracker.dispatch(event, payload)` method on the tracker instance

## Option Analysis

### Option 1: DOM CustomEvent transport + customEvents() interaction (chosen)

Good:
- The DOM is the bus: no module state, and delivery works even across duplicate SDK copies,
  because a namespaced CustomEvent is a browser-level contract, not a module-level one
- Custom events enter the exact pipeline built in ADR-0003 — `customEvents()` is just another
  interaction; trackers that don't compose it never see them
- Dispatch sites import only the defined event value

Bad:
- Dispatch requires a DOM; server-side calls need explicit handling
- Event payloads transit through `CustomEvent.detail`, observable by any page script (not a
  new exposure — DOM interactions are equally observable — but worth stating)

### Option 2: Module-level event bus

Good:
- Works without a DOM

Bad:
- Reintroduces the global state ADR-0004 forbids; silently breaks when bundlers duplicate
  the SDK, the exact micro-frontend case option 1 handles

### Option 3: tracker.dispatch() method

Good:
- Simplest data flow; no transport at all

Bad:
- Every dispatch site must import the tracker instance, inverting the "define once, dispatch
  anywhere" goal and coupling feature code to analytics wiring

## Decision

We will provide a `defineEvent(name, { schema })` factory. It returns an event object whose
`dispatch(payload)` validates the payload against the Standard Schema (ADR-0007) and then
dispatches a namespaced DOM `CustomEvent` (single event type, e.g. `steno:event`, carrying
`{ name, payload }` in `detail`) on `document` by default, overridable per dispatch for
widget- or iframe-scoped trackers.

A `customEvents()` interaction factory captures these CustomEvents at the tracker's root and
emits them as normalized `InteractionEvent`s (`type` = the defined name, `detail` = the
validated payload). Trackers opt in by composing it, exactly like `click()`.

Target API:

```ts
// events.ts — define once, import anywhere
import { defineEvent } from '@cullenlabs/steno'
import { z } from 'zod'

export const planUpgraded = defineEvent('plan-upgraded', {
  schema: z.object({ plan: z.enum(['starter', 'team']), seats: z.number().int().positive() }),
})

// feature code — no tracker import
planUpgraded.dispatch({ plan: 'team', seats: 5 })

// analytics wiring — tracker opts in
const tracker = defineTracker({ interactions: [click(), customEvents()] })
```

Dispatching in a non-browser environment (SSR) is a silent no-op, mirroring the
construction-is-DOM-safe boundary from ADR-0004; only invalid payloads throw.

## Consequences

Positive:
- "Define once, dispatch anywhere" with zero coupling between feature code and trackers
- Custom and automatic events share one pipeline, one event shape, one subscription model

Negative:
- A tracker whose root does not contain the dispatch target misses the event (documented:
  dispatch target must sit within the observed root)
- SSR no-op means server-side dispatch calls disappear silently (deliberate: instrumentation
  must never break rendering; revisit if server-side eventing becomes a goal)

Neutral:
- The `steno:event` CustomEvent name becomes a public wire contract subject to semver

## Confirmation

- Behavioural tests: dispatch before `start()` and without `customEvents()` composed captures
  nothing; dispatch with it composed delivers the validated payload to subscribers
- No module-scope mutable state appears in the implementation (code review)

## Reevaluation Triggers

- Server-side or React Native event dispatch becomes a requirement (DOM transport no longer
  universal)
- Real-world payload sizes or dispatch frequency make CustomEvent transit a measurable cost

## Links

- Standard Schema specification: https://standardschema.dev
