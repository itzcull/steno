# ADR-0006: Run behavioural tests in a real browser via Vitest Browser Mode

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Supersedes: ADR-0005 (test environment portion only)
- Related: ADR-0003, ADR-0005

## Context

ADR-0005 chose Vitest with happy-dom for speed, and named its fidelity limits as a
reevaluation trigger. That trigger has fired early: Steno's entire domain is capturing real
DOM interaction — click semantics, pointer and touch event streams, multi-touch gesture
timing. A simulated DOM asserts our assumptions about how browsers dispatch events rather
than the browser's actual behaviour; for an interaction-tracking SDK that gap is the whole
risk. Upcoming interactions (`touch()`, `multiTouch()`) depend on event sequencing that
happy-dom does not faithfully reproduce.

Vitest Browser Mode runs the same test files in a real browser via Playwright, so the
existing suite migrates with configuration changes only.

## Decision Drivers

- Capture behaviour must be verified against real browser event dispatch, not a simulation
- Touch/multi-touch work is imminent and exceeds happy-dom fidelity now, not hypothetically
- Keep one test environment; a happy-dom/browser split doubles config for no current benefit
- Stay inside Vitest (no parallel test framework)

## Considered Options

- Vitest Browser Mode with the Playwright provider (chromium, headless)
- Keep happy-dom, add browser tests later when gestures land
- Two-tier setup: happy-dom for logic tests, browser mode for capture tests
- Separate Playwright test suite alongside Vitest

## Option Analysis

### Option 1: Vitest Browser Mode, Playwright provider (chosen)

Good:
- Real event dispatch; tests verify what browsers actually do
- Existing tests run unchanged; same runner, assertions, and commands

Bad:
- Slower startup than happy-dom (~1s vs ~300ms today) and requires Playwright browser binaries

### Option 2: Keep happy-dom until gestures land

Good:
- No change now

Bad:
- Click capture is already trusted to a simulation; migration cost only grows with the suite

### Option 3: Two-tier environments

Good:
- Fast feedback for pure logic

Bad:
- Two configs and a per-file environment decision, with no pure-logic tests existing yet

### Option 4: Separate Playwright suite

Good:
- Full E2E control

Bad:
- Second framework, duplicated assertions and tooling for the same behaviours

## Decision

We will run the behavioural test suite in real Chromium via Vitest Browser Mode with the
`@vitest/browser-playwright` provider, headless by default. happy-dom is removed.

This supersedes the test-environment portion of ADR-0005; its other decisions (pnpm,
TypeScript strict, tsdown, ESM-only distribution) stand.

## Consequences

Positive:
- Event capture is verified against real browser dispatch; gesture work can proceed with trust

Negative:
- Test startup is slower; contributors and CI need Playwright chromium installed

Neutral:
- Additional browsers (firefox, webkit) can be added as extra `instances` entries when
  cross-engine behaviour matters

## Confirmation

- `vitest.config.ts` has `browser.enabled: true`; no simulated-DOM packages in devDependencies
- CI (when added) installs Playwright chromium before running `pnpm test`

## Reevaluation Triggers

- Suite growth makes browser startup a bottleneck for pure-logic tests (introduce a
  two-project split then)
- Cross-engine event differences require firefox/webkit instances
