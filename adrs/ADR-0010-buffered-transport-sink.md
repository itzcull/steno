# ADR-0010: Buffered delivery via an optional transport sink

## Status

Accepted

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

API and semantics:

```ts
import { createBufferedTransport } from '@cullenlabs/steno'

const transport = createBufferedTransport({
  send: (batch) => navigator.sendBeacon('/collect', JSON.stringify(batch)),
  maxBatchSize: 20,
  flushInterval: 5_000,
})

tracker.subscribe(transport.enqueue)

// teardown or rewiring
transport.dispose() // final flush, then detaches its timer and lifecycle listeners
```

- Flush triggers: batch-size threshold, interval timer, page lifecycle (`pagehide` /
  `visibilitychange: hidden`), and manual `flush()`. Default thresholds are fixed at
  implementation; the triggers are the contract.
- Delivery is at-most-once: the transport ignores `send`'s outcome. The signature leaves
  room for a future retry mode to interpret rejected promises without breaking changes.
- Serialization happens at the transport boundary: batch entries replace the live `target`
  element with a plain descriptor (exact fields fixed at implementation, e.g. tag, id,
  classes), so every batch survives `JSON.stringify` — including context (ADR-0009).
  Events keep the live element for ordinary subscribers. An optional `serialize(event)`
  option overrides the conversion.
- The transport owns its lifecycle: `dispose()` performs a final flush and detaches its
  timer and page-lifecycle listeners; events enqueued afterwards are ignored, since
  teardown-ordering races during unload are normal, not programming errors.
- The `send` function is the consumer's: endpoint, auth, and encoding are application
  concerns; the transport guarantees when and with what batch it is called.

Boundaries: buffering happens strictly after capture — events enter the buffer already
stamped. The CustomEvent wire and the tracker core gain no buffering responsibilities.
Offline persistence is out of scope for this decision.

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

## Resolved Questions

- **Delivery guarantees**: at-most-once, no retry. `sendBeacon` cannot report delivery
  outcomes anyway, and retry demands backoff state plus backend dedupe keys — real surface
  with no current consumer. The `send` signature (a rejected promise is observable) leaves
  room for a retry mode later.
- **Offline persistence**: out of scope. A durable queue is a subsystem of its own (quota,
  eviction, cross-tab coordination) that the at-most-once decision does not require.
- **Teardown**: the transport owns `dispose()`. It is only a subscriber — `tracker.stop()`
  cannot drain a buffer it does not know exists. Wire teardown as stop, then dispose.
- **Serialization**: at the transport boundary, default element descriptor plus an optional
  `serialize` override. Events keep the live `target` element because subscribers
  legitimately need it (enrichment, filtering by DOM state).
- **Naming**: `createBufferedTransport` — a live resource is created at wiring time, unlike
  the declarative `defineTracker`/`defineEvent` values — with `enqueue` / `flush` /
  `dispose`.

## Confirmation

Once accepted: behavioural tests assert flush at size threshold, flush on interval, flush on
`pagehide`/`visibilitychange`, manual flush, no event loss between consecutive batches, that
every batch entry survives `JSON.stringify`, and that `dispose()` delivers the remaining
buffer while later enqueues are ignored; a bundle check confirms the core entry size is
unchanged when the transport is not imported.

## Reevaluation Triggers

- Demand for guaranteed delivery or offline queues (would reopen the persistence question)
- A pre-start capture decision (separate ADR, if pursued) introducing another buffering
  point that must compose with this one
