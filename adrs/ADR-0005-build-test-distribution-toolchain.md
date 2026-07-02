# ADR-0005: Build, test, and distribution toolchain

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: Medium
- Superseded by: ADR-0006 (test environment portion only; other decisions stand)
- Related: ADR-0002

## Context

The repository is empty; the package needs a toolchain to build, type-check, test, and
eventually publish. Steno is a small, zero-dependency browser library (ADR-0002) written in
TypeScript, so the toolchain should be proportionally small: fast library bundling with type
declarations, and a test runner that can simulate DOM interaction.

The npm name `steno` is taken (typicode's file writer), so the package publishes under the
`@cullenlabs` scope.

## Decision Drivers

- Type declarations and ESM output are table stakes for a modern TS library
- Tests must dispatch DOM events (clicks, pointers, touches) quickly and deterministically
- Minimal configuration to maintain; the SDK is the product, not the pipeline
- Reproducible installs for contributors

## Considered Options

Bundler: tsdown | tsup | plain tsc
Test runner: Vitest (+ happy-dom) | Jest (+ jsdom)
Module format: ESM-only | dual ESM + CJS
Package manager: pnpm | npm | yarn | bun

## Option Analysis

### Bundler: tsdown (chosen)

Good:
- Rolldown-based, designed for TS libraries; ESM + `.d.ts` from near-zero config
- Positioned as tsup's successor with active development

Bad:
- Younger tool; ecosystem answers are thinner than tsup's

### Bundler: tsup

Good:
- Battle-tested, widely documented

Bad:
- Maintenance has slowed; its own ecosystem points to tsdown as the path forward

### Bundler: plain tsc

Good:
- Zero extra tooling

Neutral:
- Emits one file per module (fine for consumers via bundlers) but no bundling/minification
  story if a CDN/script-tag build is later needed

### Tests: Vitest + happy-dom (chosen)

Good:
- Native ESM + TS, no transform config; happy-dom dispatches Mouse/Pointer/Touch events fast

Bad:
- happy-dom fidelity is lower than a real browser; gesture edge cases may eventually need
  browser-mode tests

### Tests: Jest + jsdom

Good:
- Ubiquitous

Bad:
- Requires transform configuration for ESM TypeScript; slower; no advantage for this project

## Decision

We will use:

- **pnpm** as the package manager (pinned via `packageManager`)
- **TypeScript strict** with `tsc --noEmit` as the type-check gate
- **tsdown** to build ESM-only output plus `.d.ts` into `dist/`
- **Vitest with happy-dom** for behavioural tests
- **ESM-only distribution** as `@cullenlabs/steno`, `sideEffects: false`, publishing only `dist/`

## Consequences

Positive:
- Near-zero config; fast feedback; tree-shaking-friendly output (supports ADR-0003's goals)

Negative:
- ESM-only excludes legacy CJS consumers
- Betting on tsdown's youth; migration to tsup/tsc is cheap if it stalls

Neutral:
- All toolchain packages are devDependencies; the zero-runtime-dependency rule (ADR-0002)
  is unaffected

## Confirmation

- CI (when added) runs `pnpm typecheck`, `pnpm test`, `pnpm build` on every PR
- `package.json` has no `main`/`require` CJS entries; `exports` maps types + ESM only

## Reevaluation Triggers

- Material demand for CJS or a CDN/IIFE script-tag build
- tsdown stalls or breaks; gesture tests exceed happy-dom's fidelity
