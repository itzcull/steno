# ADR-0009: Session context properties enrich events at the tracker

## Status

Proposed

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: Medium
- Related: ADR-0003, ADR-0004, ADR-0007, ADR-0008

## Context

Analytics events carry two kinds of data: what happened (the payload a dispatch site knows —
plan, seats, cart value) and who/where it happened (session-prevalent properties — userId,
accountId, tenant, app area). Today every custom event schema would have to include the
session properties, forcing each dispatch site to plumb identity it has no business knowing,
and bloating every schema with the same repeated fields.

Two prior decisions constrain where ambient context can live: the library holds no
module-level state (ADR-0004), and custom event dispatch sites have no tracker reference
(ADR-0008). Session identity, meanwhile, is naturally known exactly where the tracker is
wired — the app shell that handles login/logout.

Although the need surfaced for custom events, captured DOM interactions (clicks, touches)
need the same enrichment: a click without a userId is as anonymous as a custom event.

## Decision Drivers

- Dispatch sites must not provide session-prevalent properties, nor import the tracker
- No module-level state (ADR-0004); must survive duplicate SDK copies (ADR-0008)
- The schema-validated payload (ADR-0007) must stay distinct from ambient properties — a
  validated contract must not silently grow unvalidated fields
- All event kinds — DOM interactions and custom events — need the same context
- Context changes over a session (login, logout, account switch) and events must reflect
  the context current at capture time

## Considered Options

- Context state on the tracker instance, merged into every emitted event
- Module-level context store with an importable `setContext()`
- Context bound per event definition in `defineEvent()`
- Do nothing: consumers enrich events in their `subscribe` callback

## Option Analysis

### Option 1: Tracker-instance context (chosen)

Good:
- Lives where session identity is known (analytics wiring), not at dispatch sites
- Consistent with ADR-0004 (instance state, no globals) and enriches interactions and
  custom events uniformly at the single fan-out point
- Widget-scoped trackers get widget-scoped context for free

Bad:
- Apps running several trackers must set context on each
- Events captured before the app sets context carry incomplete context (inherent race at
  session boundaries; also true of every alternative)

### Option 2: Module-level context store

Good:
- One `setContext()` import works from anywhere

Bad:
- Exactly the global state ADR-0004 forbids; silently splits when bundlers duplicate the SDK

### Option 3: Context bound in defineEvent()

Good:
- Keeps everything at the definition site

Bad:
- Wrong granularity: context is session-scoped, not event-type-scoped; every definition
  repeats the wiring, and DOM interactions get nothing

### Option 4: Consumers enrich in subscribe()

Good:
- Possible today with zero SDK surface

Bad:
- Every subscriber re-implements merge and identity tracking; no shared event shape —
  the repetition this feature exists to remove, moved one layer down

## Decision

We will hold context as mutable state on the tracker instance and stamp it onto every
`InteractionEvent` at capture time, as a `context` field separate from `detail`.

Proposed shape (to be refined before acceptance):

```ts
const tracker = defineTracker({
  interactions: [click(), customEvents()],
  context: { app: 'dashboard' },                       // initial, static context
})

// auth wiring — shallow merge
tracker.setContext({ userId: 'u_1', accountId: 'a_9' })

// every event then carries:
// { type, target, timestamp, detail, context: { app: 'dashboard', userId: 'u_1', accountId: 'a_9' } }
```

Boundaries: `detail` remains exclusively the schema-validated payload (ADR-0007); context is
never merged into it. Context is read at capture time — events reflect the context current
when they were captured, not when they are consumed.

## Consequences

Positive:
- Dispatch sites and event schemas stay free of session plumbing; one enrichment point

Negative:
- `InteractionEvent` gains a field (pre-1.0 shape change)
- Session-boundary races are the integrator's to manage (set context before `start()` when
  identity is already known)

Neutral:
- Context is deliberately unvalidated at this stage; it is set by the app shell, not
  arbitrary call sites

## Open Questions (resolve before acceptance)

- Clearing semantics: does `clearContext()` reset to the initial `context` option or to empty?
  Does `setContext({ key: undefined })` delete a key?
- Lazy values: allow function-valued context entries evaluated per event (e.g. current
  route)?
- Should an optional context schema (Standard Schema, per ADR-0007) validate context shape?
- Read access: expose `tracker.context` or keep it write-only?

## Confirmation

Once accepted: behavioural tests assert events carry the context current at capture time,
events captured before `setContext` carry only initial context, and `detail` never contains
context keys.

## Reevaluation Triggers

- Apps with many trackers report context-synchronization pain (would motivate a shared
  context composable)
- Demand for per-dispatch context overrides
