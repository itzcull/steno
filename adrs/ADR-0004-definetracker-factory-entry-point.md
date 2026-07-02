# ADR-0004: defineTracker() factory is the sole entry point

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0002, ADR-0003

## Context

Integrators need a way to construct a tracker from composed interactions (ADR-0003), share
that configured tracker across their application, and control when it attaches DOM listeners.
Analytics SDKs traditionally expose a module-level singleton (`analytics.init(key)`), which
makes isolation, testing, and multiple instances (widgets, iframes, micro-frontends) awkward.

Modern libraries in the ecosystem Steno targets (Vue, Pinia, Nuxt) use `defineX()` factories:
a module calls the factory once, exports the resulting instance, and the rest of the
application imports it. This idiom is a stated design goal for Steno.

## Decision Drivers

- Applications should define the tracker once and import the instance anywhere
- Construction must be side-effect free and safe without a DOM (SSR, tests, module top-level)
- Multiple isolated trackers must be possible (per widget, per iframe, per test)
- Familiar idiom lowers the adoption curve

## Considered Options

- `defineTracker(options)` factory returning a tracker object
- Module-level singleton API (`steno.init(...)`, `steno.track(...)`)
- Exported class (`new Tracker(options)`)

## Option Analysis

### Option 1: defineTracker() factory

Good:
- Instance-per-call: isolation for tests and multi-tracker setups is free
- Construction is pure composition; DOM work is deferred to an explicit lifecycle method
- Matches the `defineX` idiom integrators already know
- Return type is a plain object interface — implementation stays private and swappable

Bad:
- One more line than a global singleton for the simplest integration

### Option 2: Module-level singleton

Good:
- Shortest possible happy path

Bad:
- Hidden global state; tests must reset the world between cases
- One tracker per page, by construction
- Import of the module and configuration of the singleton happen at a distance

### Option 3: Exported class

Good:
- Also instance-based; equivalent isolation

Bad:
- Exposes a constructable type surface (inheritance invitations, `instanceof` coupling)
- `new Tracker()` invites subclassing as the extension mechanism, conflicting with ADR-0003

## Decision

We will expose `defineTracker(options)` as the only way to construct a tracker. It returns a
plain object implementing the public `Tracker` interface with explicit lifecycle and
subscription methods: `start()` attaches the composed interactions' listeners (defaulting to
`document`, overridable for widgets/iframes), `stop()` detaches them, and
`subscribe(listener)` registers a consumer of interaction events, returning an unsubscribe
function.

This decision means the library holds no module-level state, `defineTracker` never touches
the DOM (only `start()` does), and no class is exported.

## Consequences

Positive:
- Trackers are isolated, testable values; SSR-safe module-top-level definition
- The public surface is an interface, leaving the implementation free to change

Negative:
- Integrators own the wiring of events to their analytics backend via `subscribe`
  (no built-in transport yet — a deliberate deferral, revisit when real backends are targeted)

Neutral:
- Calling `start()` twice or `stop()` when idle is a no-op; lifecycle is idempotent

## Confirmation

- The package's public exports contain factories, functions, and types only — no classes,
  no mutable module state
- Behavioural tests construct trackers exclusively through `defineTracker`

## Reevaluation Triggers

- Demand for a built-in transport/batching layer (would extend the tracker interface — new ADR)
- Evidence that per-instance trackers make cross-cutting concerns (consent, sampling) unwieldy
