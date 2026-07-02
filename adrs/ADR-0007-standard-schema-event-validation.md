# ADR-0007: Validate custom events through the Standard Schema specification

## Status

Proposed

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: Medium
- Related: ADR-0002, ADR-0008

## Context

Steno will let developers define their own domain events (ADR-0008) alongside the built-in
DOM interactions. A defined event has a payload, and payloads sent to analytics backends are
notoriously drift-prone: a renamed field silently corrupts months of data. Validation at the
dispatch site is the fail-fast boundary.

Developers already own a validation library — zod, valibot, arktype, and others — and will
not adopt an SDK that forces a second one. The Standard Schema specification
(`@standard-schema/spec`) is a community interface for exactly this: a validator-agnostic
`~standard.validate()` contract implemented natively by zod (≥3.24), valibot (≥1.0),
arktype (≥2.0), Effect Schema, and a growing list. The spec package is types-only — zero
runtime cost.

Note: joi and yup do not implement Standard Schema natively; they require a thin userland
adapter (the interface is a single method, so wrapping is trivial).

## Decision Drivers

- Developers must bring their own validator; the SDK must not pick one for them
- Zero runtime dependencies (ADR-0002) — the SDK cannot ship a validation library
- Payload types should be inferred from the schema, not declared twice
- Event dispatch is synchronous; validation on the dispatch path must be too

## Considered Options

- Accept any Standard Schema v1 validator
- Couple to a single validator (e.g. zod as a peer dependency)
- Define a bespoke Steno validator interface
- No runtime validation; trust the TypeScript types

## Option Analysis

### Option 1: Standard Schema v1 (chosen)

Good:
- One integration point covers every compliant validator, present and future
- `@standard-schema/spec` is types-only: zero runtime dependency, full type inference
  (`InferInput`/`InferOutput`)
- Community-standard; validator authors maintain compliance, not us

Bad:
- Non-compliant validators (joi, yup) need a userland adapter
- The spec permits async validation; a synchronous dispatch path must reject async results

### Option 2: Single validator peer dependency

Good:
- Simplest implementation and documentation

Bad:
- Forces a validator on every consumer; excludes the rest of the ecosystem

### Option 3: Bespoke validator interface

Good:
- Full control over the contract

Bad:
- Reinvents Standard Schema; every consumer writes an adapter instead of only joi/yup users

### Option 4: No runtime validation

Good:
- Zero cost

Bad:
- Types vanish at runtime; malformed payloads reach the analytics backend silently — the
  exact failure mode this feature exists to prevent

## Decision

We will accept any validator implementing Standard Schema v1 as the schema for a defined
event. Validation runs at dispatch via `schema['~standard'].validate(payload)`; the
dispatch payload type is inferred from the schema.

Boundaries: `@standard-schema/spec` is a type-only devDependency, keeping `dependencies`
empty (ADR-0002). Async validation results are a defect on a synchronous dispatch path —
dispatch throws if `validate` returns a Promise. Invalid payloads fail fast: dispatch throws
with the spec's issues attached rather than delivering unvalidated data.

## Consequences

Positive:
- Bring-your-own-validator with no SDK lock-in; payload contracts enforced at the source

Negative:
- joi/yup users must wrap their schemas in a Standard Schema adapter
- Throwing on invalid payloads means instrumentation bugs can surface in production paths
  (deliberate fail-fast; see reevaluation triggers)

Neutral:
- Validators remain application dependencies; bundle cost is the consumer's existing choice

## Confirmation

- `package.json` `dependencies` remains empty; the spec package appears only in devDependencies
- Behavioural tests exercise at least two different Standard Schema validators against the
  same event definition

## Reevaluation Triggers

- Field demand for non-throwing error handling (would introduce an error-reporting hook ADR)
- Standard Schema v2, or a materially better cross-validator interface, ships
- Demand for async validation on dispatch (would require a queued dispatch design)

## Links

- Standard Schema specification: https://standardschema.dev
