# ADR-0014: A mutation fundamental reports page response

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0011, ADR-0012, ADR-0013

## Context

ADR-0011's `deadClick` candidate — a click the page never responds to — is blocked on a
signal no existing fundamental provides: *did the page do anything?* Recognizers must stay
DOM-free (they observe the captured stream, not the page), so page response has to become
an event. The platform's primitive for observing response is `MutationObserver`, which is
not a DOM event listener — but the `Interaction` contract only promises a `setup` that
attaches observation and a cleanup that detaches it, so an observer fits the existing
contract without change.

Mutations fire at animation frequency on animated pages; an unthrottled stream would flood
subscribers the same way raw `pointermove` would (ADR-0012).

## Decision Drivers

- `deadClick` (and future response-aware derivations) need response-as-an-event
- Recognizers must not measure the DOM themselves (ADR-0011)
- Structure only, never content — mutation payloads must not leak text or attribute values
  (ADR-0013's principle extended beyond forms)
- Animation-heavy pages must not flood subscribers, but a response must never be silently
  dropped — a missed response turns into a false dead click

## Considered Options

- A `mutation()` fundamental emitting sampled, structure-only counts
- `deadClick()` embedding its own private `MutationObserver`
- Navigation-only response signals (history/popstate)

## Option Analysis

### Option 1: mutation() fundamental (chosen)

Good:
- One observation layer feeds N response-aware derivations, like every other fundamental
- The response signal is itself useful analytics (page activity level)

Bad:
- One more concept in the catalogue that is not strictly a *user* interaction

### Option 2: deadClick embeds its own observer

Good:
- No new public fundamental

Bad:
- Exactly the private-capture pattern ADR-0011 rejected: every response-aware derivation
  re-observes the DOM, and the recognizer is no longer testable over event sequences

### Option 3: Navigation-only signals

Good:
- Cheap

Bad:
- Misses in-place UI response entirely — the dominant response mode in SPAs; MPA
  navigations unload the page anyway, so a pending dead-click timer dies with it and needs
  no signal

## Decision

`mutation()` is a fundamental that observes DOM mutations under the tracker's root
(no-op when the root is not a `Node`) and emits `dom-mutation` events carrying
structure-only counts: `{ nodesAdded, nodesRemoved, attributesChanged }` — never node
content, attribute values, or text.

Emission is sampled leading-and-trailing (default 200 ms, like `scroll()`): the first batch
in a window reports immediately, further batches accumulate into one trailing report — so
animation noise is bounded but a response is never silently dropped.

`deadClick({ wait })` then derives: `requires: ['click', 'mutation']`, monitors the most
recent click, and emits `dead-click` if no `dom-mutation` (or `scroll`, when composed)
arrives within the wait window (default 1000 ms). Only the latest click is monitored —
rage-clicking a dead control is `rageClick`'s story; one dead click per second of silence
is `deadClick`'s.

## Consequences

Positive:
- `deadClick` completes the ADR-0011 candidate set that is implementable client-side

Negative:
- A `MutationObserver` with `subtree: true` on the root has a real (small) cost on
  mutation-heavy pages; integrators compose `mutation()` only when a derivation needs it

Neutral:
- `dom-mutation` events carry `target: null` — a batch spans many nodes and picking one
  would misattribute it

## Confirmation

Behavioural tests assert: mutations inside the root emit counts; mutations outside a
scoped root emit nothing; a click followed by silence emits `dead-click` after the wait; a
click followed by a mutation does not.

## Reevaluation Triggers

- Response-aware derivations needing *which element* responded (would revisit per-record
  targets)
- Field evidence that sampling still floods or still misses responses at the default window
