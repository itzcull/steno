# ADR-0002: Framework-agnostic browser core with zero runtime dependencies

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0003, ADR-0004

## Context

Steno is a behavioural analytics SDK that captures user interactions (clicks, touches,
multi-touch gestures) in web applications. Analytics SDKs are embedded in other people's
applications: every byte of the SDK ships to the host application's users, every runtime
dependency is a supply-chain liability the host inherits, and any framework coupling
excludes every other framework's users.

The interactions Steno observes are standard DOM events; the platform APIs are sufficient
without abstraction layers.

## Decision Drivers

- Bundle size is a first-order adoption criterion for embedded SDKs
- Host applications inherit our supply-chain risk; analytics code handles behavioural data
- The SDK must be adoptable from React, Vue, Svelte, plain script tags, etc. alike
- Standard DOM APIs (`addEventListener`, `PointerEvent`, `TouchEvent`) cover the domain

## Considered Options

- Framework-agnostic core built only on standard DOM APIs, zero runtime dependencies
- Framework-agnostic core with utility dependencies (event libraries, gesture recognizers)
- Framework-first SDK (e.g. React hooks as the primary API)

## Option Analysis

### Option 1: Zero-dependency framework-agnostic core

Good:
- Smallest possible install and bundle footprint; no transitive supply-chain exposure
- One core serves every rendering stack; adapters can wrap it later
- No dependency upgrade churn

Bad:
- We re-implement small utilities (e.g. gesture state machines) that libraries provide

### Option 2: Core with utility dependencies

Good:
- Faster initial development of complex gestures

Bad:
- Transitive dependencies ship to every host application's users
- Gesture libraries bring their own event models, fighting our middleware contract (ADR-0003)

### Option 3: Framework-first SDK

Good:
- Idiomatic integration for that one framework

Bad:
- Excludes the majority of the potential audience; core logic entangled with render lifecycle

## Decision

We will build the Steno core as a framework-agnostic browser library with zero runtime
dependencies, using only standard DOM APIs.

This decision means `package.json` `dependencies` stays empty for the core package.
Framework-specific ergonomics (React hooks, Vue composables) are future separate adapter
packages that depend on the core, never the reverse.

## Consequences

Positive:
- Adoptable anywhere a DOM exists; minimal footprint; no dependency audits for hosts

Negative:
- Gesture recognition (multi-touch, swipes) must be implemented in-house
- We forgo framework-native ergonomics in the core API

Neutral:
- Constructing a tracker must be safe in non-DOM environments (SSR); DOM access is deferred
  to explicit initialisation (see ADR-0004)

## Confirmation

- CI check / code review: `dependencies` in `package.json` remains empty
- Bundle size is tracked once the package publishes

## Reevaluation Triggers

- A capability emerges that is prohibitively expensive to implement in-house
- The SDK expands beyond the browser (e.g. React Native), where DOM APIs no longer suffice
