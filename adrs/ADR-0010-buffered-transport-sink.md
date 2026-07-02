# ADR-0010: Buffered delivery via an optional transport sink

## Status

Proposed

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: Medium
- Related: ADR-0002, ADR-0003, ADR-0004, ADR-0008, ADR-0009

## Context

ADR-0004 deferred transport: integrators wire events to their backend via `subscribe`, one
event at a time. Real backends make that untenable — an HTTP request per click is
unacceptable, and the naive `subscribe → fetch` pattern loses the final events of every
session to the page-unload window, the canonical analytics failure. Batching with
unload-safe flushing (`navigator.sendBeacon`, `fetch` with `keepalive`) is well-understood
but genuinely fiddly: beacon payload limits, `pagehide` vs `visibilitychange` quirks,
draining on teardown. Every integrator would re-implement it, mostly wrongly.

The question arose whether to buffer at the `steno:event` CustomEvent wire (ADR-0008),
since dispatch calls are already observable there. That placement fails structurally: DOM
interactions never ride the wire (clicks go listener → emit directly), so a wire buffer
covers only custom events and splits delivery semantics in two; capture-time stamping —
timestamps today, session context per ADR-0009 — would race the queue (a logout would
mislabel buffered events); and the wire's interop value for duplicate SDK copies
(micro-frontends) depends on it remaining a dumb, synchronous browser contract.

Buffering is therefore a delivery concern, downstream of the tracker's fan-out — the single
point where interactions and custom events converge, already stamped.

## Decision Drivers

- Batched, unload-safe delivery must be solved once, correctly, in the SDK
- DOM interactions and custom events must share one delivery path with identical semantics
- Capture-time stamping (timestamp, context) must not be delayed by delivery concerns
- The wire contract stays dumb (ADR-0008); the tracker core stays composition + fan-out (ADR-0004)
- Transport must be optional and tree-shakeable (ADR-0003 philosophy) with zero runtime
  dependencies — `sendBeacon`/`fetch` are platform APIs (ADR-0002)

## Considered Options

- Buffered transport sink downstream of fan-out, built on `subscribe`
- Buffer at the `steno:event` CustomEvent wire
- Buffering built into the tracker core (`defineTracker` flush options)
- Do nothing: integrators implement batching themselves

## Option Analysis

### Option 1: Buffered transport sink on subscribe (chosen)

Good:
- Sits at the one point where all event kinds converge, already stamped with timestamp/context
- Separately importable: consumers who wire their own delivery pay zero bundle cost
- `subscribe` remains the composition primitive; a transport is just a well-built subscriber
- Testable in isolation from capture

Bad:
- Introduces a second public concept (sink) alongside interactions

### Option 2: Buffer at the CustomEvent wire

Good:
- Observes dispatch calls without a tracker

Bad:
- Covers only custom events — interactions bypass the wire entirely
- Delays capture: buffered events would be stamped with post-hoc context (wrong user after logout)
- Duplicate SDK copies each buffering the shared wire is a coordination failure by design

### Option 3: Buffering inside the tracker core

Good:
- One-stop configuration on `defineTracker`

Bad:
- Ships flush timers, beacon logic, and batch state in every bundle whether used or not
- Couples core lifecycle to delivery policy; core's job is composition and fan-out (ADR-0004)

### Option 4: Userland batching

Good:
- Zero SDK surface

Bad:
- Unload-safe batching is exactly the hard, undifferentiated work an SDK exists to absorb;
  each consumer redoes it with the classic loss bugs

## Decision

We will provide a separately importable buffered transport factory that consumes events via
the existing subscription primitive and owns batching and flush policy.

Proposed shape (to be refined before acceptance):

```ts
import { createBufferedTransport } from '@cullenlabs/steno'

const transport = createBufferedTransport({
  send: (batch) => navigator.sendBeacon('/collect', JSON.stringify(batch)),
  maxBatchSize: 20,
  flushInterval: 5_000,
})

tracker.subscribe(transport.handle)
```

Flush triggers: batch-size threshold, interval timer, page lifecycle (`pagehide` /
`visibilitychange: hidden`), and manual `flush()`. The `send` function is the consumer's:
endpoint, auth, and encoding are application concerns; the transport guarantees when and
with what batch it is called.

Boundaries: buffering happens strictly after capture — events enter the buffer already
stamped. The CustomEvent wire and the tracker core gain no buffering responsibilities.

## Consequences

Positive:
- Unload-safe batched delivery implemented once; consumers get it by composing one sink

Negative:
- In-memory buffering is at-most-once: a crashed or killed tab loses the unsent batch
- `sendBeacon` payload limits (~64KB) bound practical batch sizes; oversized batches are
  the transport's problem to split
- New public sink contract to keep stable

Neutral:
- Multiple transports can subscribe to one tracker (e.g. two backends) at the consumer's cost

## Open Questions (resolve before acceptance)

- Delivery guarantees: is at-most-once acceptable at first, or do we need retry with
  backoff and an at-least-once mode (with dedupe keys) from the start?
- Offline persistence (IndexedDB/localStorage queue): in scope, later layer, or never?
- Teardown: does `tracker.stop()` imply drain, or does the transport own `dispose()`/drain?
- Serialization: `InteractionEvent.target` is a live `Element` and cannot cross
  `JSON.stringify`. Does the transport boundary define a serializable event form (e.g.
  target → selector/descriptor), or does the event itself gain one?
- Naming: `createBufferedTransport` vs sink-first vocabulary; align with eventual
  framework-adapter naming

## Confirmation

Once accepted: behavioural tests assert flush at size threshold, flush on interval, flush on
`pagehide`/`visibilitychange`, manual flush, and no event loss between consecutive batches;
a bundle check confirms the core entry size is unchanged when the transport is not imported.

## Reevaluation Triggers

- Demand for guaranteed delivery or offline queues (would reopen the persistence question)
- A pre-start capture decision (separate ADR, if pursued) introducing another buffering
  point that must compose with this one
