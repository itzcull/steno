# ADR-0003: Interactions compose as middleware, modelled on floating-ui

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0002, ADR-0004

## Context

Behavioural analytics SDKs must answer: how does the integrator specify *which* interactions
to capture? Established autocapture SDKs (Heap, PostHog) capture everything and filter later,
configured through boolean flags. That design bundles every capture capability into the SDK
whether used or not, and extending capture requires changes to the SDK itself.

floating-ui solved an analogous composition problem for positioning: behaviour is expressed
as an ordered array of middleware objects produced by factory functions
(`[offset(10), flip(), shift()]`). Each middleware is independently importable,
tree-shakeable, and third parties can publish their own.

Steno's design goal is the same shape for interaction capture: integrators compose exactly
the interactions they want — clicks, touches, multi-touch, and interactions we have not
thought of yet.

## Decision Drivers

- Unused capture logic must be tree-shakeable out of host application bundles (ADR-0002)
- Third parties must be able to define custom interactions without forking the SDK
- Capture behaviour should be explicit at the call site, not implied by defaults
- Complex interactions (double-tap, pinch) need private state and configuration; booleans
  cannot express them

## Considered Options

- Middleware-style composition: factory functions producing interaction objects (floating-ui pattern)
- Boolean/option flags on a monolithic tracker config (`{ clicks: true, touches: true }`)
- Raw DOM event-name strings (`interactions: ['click', 'touchstart']`)
- Class inheritance (integrators subclass a base `Interaction` class)

## Option Analysis

### Option 1: Middleware-style factory composition

Good:
- Each interaction is a separate import → dead code eliminates cleanly
- Factories accept options (`multiTouch({ pointers: 2 })`), enabling stateful, configurable recognizers
- The `Interaction` contract is open: userland interactions are first-class
- Proven ergonomics; familiar to anyone who has used floating-ui

Bad:
- More verbose than flags for the simplest cases
- The `Interaction` interface becomes public API; its stability is a semver obligation

### Option 2: Boolean flags on monolithic config

Good:
- Tersest possible configuration

Bad:
- All capture code ships regardless of flags; no tree-shaking
- Closed set: new interactions require SDK releases
- Cannot express per-interaction configuration or state

### Option 3: Raw DOM event-name strings

Good:
- Trivial to implement and understand

Bad:
- An interaction is not an event: "double tap" and "pinch" span many DOM events with timing
  and state; strings cannot capture that
- Pushes normalization and gesture logic onto every consumer

### Option 4: Class inheritance

Good:
- Extensible in principle

Bad:
- Inheritance couples userland to our internals far more tightly than a small interface
- Worse tree-shaking; awkward composition of behaviours

## Decision

We will express capture behaviour as composable interaction middleware: factory functions
(`click()`, `touch()`, `multiTouch(options)`) that return objects satisfying a public
`Interaction` contract, passed as an array when defining a tracker (ADR-0004).

The contract is intentionally minimal: an interaction has a `name` and a `setup(context)`
function that attaches its own DOM listeners and returns a cleanup function. The context
provides the observation root and an `emit` function through which the interaction reports
normalized interaction events. All capture logic — listener choice, gesture state, event
normalization — is encapsulated inside the interaction.

## Consequences

Positive:
- Bundles contain only the interactions an integrator composes
- The interaction ecosystem is open; custom interactions need no SDK changes
- Each interaction is independently testable through the same public contract

Negative:
- `Interaction` and `InteractionContext` are public contracts; breaking them is a major version
- Setup is more verbose than a boolean-flag config

Neutral:
- The tracker core shrinks to composition, lifecycle, and event fan-out; domain logic lives
  in the interactions

## Confirmation

- Every capture capability lands as an `Interaction` factory, never as a tracker option or flag
- Behavioural tests exercise interactions solely through the public contract
  (`defineTracker` + factory), never through internals

## Reevaluation Triggers

- The `Interaction` contract proves insufficient for a real gesture (e.g. needs cross-interaction
  coordination), forcing repeated contract growth
- Evidence that the composition API is a significant adoption barrier versus autocapture defaults

## Links

- floating-ui middleware docs: https://floating-ui.com/docs/middleware
