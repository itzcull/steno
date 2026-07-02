# ADR-0001: Record architecture decisions

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High

## Context

Steno is a greenfield open-source SDK. Its design goals — a composable, middleware-style
interaction tracking API — are opinionated, and future contributors (and future us) will need
the rationale behind them to review changes coherently and avoid re-litigating settled debates.
The project starts with zero code, so the decision log can be complete from day one.

## Decision Drivers

- Open-source contributors need decision rationale without access to private discussions
- Design goals must be reviewable artifacts (debatable in pull requests)
- Rationale decays fastest at project start, when decisions are densest

## Considered Options

- Nygard-style ADRs committed to the repository
- A wiki or external document store
- No decision records (rationale lives in commit messages and PR descriptions)

## Option Analysis

### Option 1: ADRs in the repository

Good:
- Versioned alongside the code they govern; reviewable in PRs
- Standard practice in open source; contributors know the format

Bad:
- Requires discipline to keep writing them as the project matures

### Option 2: Wiki or external documents

Good:
- Easier casual editing

Bad:
- Detached from code review; drifts silently; often inaccessible to external contributors

### Option 3: No decision records

Good:
- Zero overhead

Bad:
- Rationale scattered across commits and PRs; settled debates repeat

## Decision

We will keep Architecture Decision Records in an `adrs/` folder at the repository root,
named `ADR-NNNN-short-kebab-title.md` with monotonically increasing numbers.

Accepted ADRs are append-only: a change to an accepted decision requires a new ADR that
supersedes the old one, never an edit of history.

## Consequences

Positive:
- Design goals are durable, reviewable, and discoverable from the repo root

Negative:
- Writing overhead for each architecturally significant decision

## Confirmation

- PRs that change system structure, public API contracts, or tooling reference an ADR
  (existing or added in the same PR)

## Reevaluation Triggers

- ADRs stop being written or referenced in reviews for a sustained period
