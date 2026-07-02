# Steno

Composable behavioural analytics interaction tracking for the web.

Steno captures user interactions — clicks, touches, multi-touch gestures — by composing
exactly the interactions you want to track, using a middleware-style API inspired by
[floating-ui](https://floating-ui.com/docs/middleware). Framework-agnostic, zero runtime
dependencies.

> **Status**: early development. The fundamental interactions, custom events, and the
> full derived-behaviour catalogue ([ADR-0011](./adrs/ADR-0011-derived-behaviours.md)) —
> rage clicks, dead clicks, drags, flicks, multi-touch, pinch/spread, scroll thrash,
> reading depth, hesitation, form abandonment — are implemented.

## Usage

Define a tracker once, import it anywhere:

```ts
// tracker.ts
import { click, customEvents, defineTracker } from '@cullenlabs/steno'

export const tracker = defineTracker({
  interactions: [click(), customEvents()],
})
```

```ts
// app entry
import { tracker } from './tracker'

tracker.subscribe((event) => {
  // { type: 'click', target, timestamp, detail: { x, y, button } }
  sendToYourAnalyticsBackend(event)
})

tracker.start() // attaches listeners (document by default)
```

Interactions are independently importable and tree-shakeable; custom interactions are
first-class — implement the `Interaction` interface and pass it alongside the built-ins.

### Built-in interactions

| Factory | Emits | Detail |
| --- | --- | --- |
| `click()` | `click` | `x`, `y`, `button` |
| `doubleClick()` | `double-click` | `x`, `y`, `button` |
| `contextMenu()` | `context-menu` | `x`, `y`, `button` |
| `pointer(options?)` | `pointer-down`, `pointer-up`, `pointer-cancel`, and `pointer-move` when `{ moves: true }` (sampled per pointer, `moveInterval` default 50 ms) | `x`, `y`, `pointerId`, `pointerType`, `isPrimary`; `button` on down/up |
| `scroll(options?)` | `scroll` (sampled; a burst's final position is always reported) | `x`, `y`, `progress` (0–1 of the scrollable extent) |
| `submit()` | `submit` | `method`, `action` |
| `change()` | `change` | `name`, `kind` |
| `focus()` | `focus`, `blur` | — |
| `mutation(options?)` | `dom-mutation` (sampled; page response, not user input) | `nodesAdded`, `nodesRemoved`, `attributesChanged` |
| `customEvents()` | your event names | the schema-validated payload |

One `pointer()` covers mouse, touch, and pen — touches are pointers with
`pointerType: 'touch'`, and multi-touch arrives as concurrent `pointerId`s
([ADR-0012](./adrs/ADR-0012-pointer-event-fundamentals.md)). Form interactions capture
structure, never what the user entered — no values, no checked state, no keystrokes
([ADR-0013](./adrs/ADR-0013-value-free-form-capture.md)); value-bearing analytics goes
through `defineEvent()` below.

### Derived behaviours

Higher-order behaviours are ordinary interactions that observe the captured event stream
instead of the raw DOM ([ADR-0011](./adrs/ADR-0011-derived-behaviours.md)). They compose
like any interaction and declare the fundamentals they derive from — composing one without
its feed throws at `defineTracker`.

```ts
import { click, defineTracker, rageClick } from '@cullenlabs/steno'

const tracker = defineTracker({
  interactions: [click(), rageClick({ clicks: 3, within: 800 })],
})

// one event per frustration burst:
// {
//   type: 'rage-click',
//   target,                                    // the hammered element
//   detail: {
//     clicks: 3,
//     duration: 620,
//     evidence: [...],                         // serialized constituent clicks
//   },
// }
```

| Factory | Requires | Emits | Recognizes |
| --- | --- | --- | --- |
| `rageClick(options?)` | `click` | `rage-click` | repeated clicks on one element in a tight window; one event per burst |
| `deadClick(options?)` | `click`, `mutation` | `dead-click` | a click with no page response within the wait window |
| `multiTouch(options?)` | `pointer` | `multi-touch` | concurrent touch pointers; one event per touch episode |
| `drag(options?)` | `pointer` (compose `{ moves: true }` for trajectories) | `drag` | a press travelling beyond a distance threshold before release |
| `flick(options?)` | `drag` | `flick` | a short drag released at high velocity, with its dominant direction |
| `pinch(options?)` / `spread(options?)` | `pointer` (compose `{ moves: true }` for trajectories) | `pinch`, `spread` | two touches converging / diverging by the threshold |
| `scrollThrash(options?)` | `scroll` | `scroll-thrash` | rapid scroll direction reversals — searching without finding |
| `readingDepth(options?)` | `scroll` | `reading-depth` | depth milestones (25/50/75/100%) passed, once per target |
| `hesitation(options?)` | `focus`, `change` | `hesitation` | a long focus dwell that produces no change |
| `formAbandonment(options?)` | `focus`, `change`, `submit` | `form-abandonment` | fields changed on a form that never submits before focus leaves it |

Custom derivations are first-class: `setup({ emit, observe })` receives `observe(listener)`
to subscribe to every captured event (already stamped with timestamp and context), and the
`requires` field names the fundamentals your recognizer needs. Derivations can observe
other derivations — `flick()` is built on `drag`.

### Custom events

Define domain events with the validator you already use — anything implementing
[Standard Schema](https://standardschema.dev) (zod ≥3.24, valibot ≥1.0, arktype ≥2.0, …).
Dispatch them from anywhere; no tracker import needed. Trackers opt in by composing
`customEvents()`.

```ts
// events.ts — define once, import anywhere
import { defineEvent } from '@cullenlabs/steno'
import { z } from 'zod'

export const planUpgraded = defineEvent('plan-upgraded', {
  schema: z.object({ plan: z.enum(['starter', 'team']), seats: z.number().int().positive() }),
})
```

```ts
// feature code
import { planUpgraded } from './events'

planUpgraded.dispatch({ plan: 'team', seats: 5 }) // validated, then delivered as
// { type: 'plan-upgraded', target, timestamp, detail: { plan: 'team', seats: 5 } }
```

Payload types are inferred from the schema; invalid payloads throw at the dispatch site.
Dispatching without a DOM (SSR) is a silent no-op.

### Session context

Set session-prevalent properties once; every event — interactions and custom events alike —
carries a snapshot of them in `event.context`, separate from the schema-validated `detail`.

```ts
const tracker = defineTracker({
  interactions: [click(), customEvents()],
  context: { app: 'dashboard' },              // static; clearContext() restores this
})

tracker.setContext({ userId: 'u_1' })         // shallow merge on login
tracker.setContext({ userId: undefined })     // undefined removes a key
tracker.clearContext()                        // logout: back to { app: 'dashboard' }
```

Type the context by passing a generic: `defineTracker<AppContext>({ ... })` types
`setContext`, and `event.context` end-to-end.

### Batched delivery

Wire a buffered transport to batch events and flush them safely — on batch size, on an
interval, on page hide, or manually. Delivery is at-most-once; batches are
JSON-serializable (live target elements become plain descriptors).

```ts
import { createBufferedTransport } from '@cullenlabs/steno'

const transport = createBufferedTransport({
  send: (batch) => navigator.sendBeacon('/collect', JSON.stringify(batch)),
  maxBatchSize: 20,
  flushInterval: 5_000,
})

tracker.subscribe(transport.enqueue)
// teardown: transport.dispose() — final flush, then detaches timers/listeners
```

## Design goals

Design decisions are recorded as ADRs in [`adrs/`](./adrs):

- [ADR-0001](./adrs/ADR-0001-record-architecture-decisions.md) — record architecture decisions
- [ADR-0002](./adrs/ADR-0002-framework-agnostic-zero-dependency-core.md) — framework-agnostic, zero-dependency core
- [ADR-0003](./adrs/ADR-0003-composable-interaction-middleware-api.md) — interactions compose as middleware
- [ADR-0004](./adrs/ADR-0004-definetracker-factory-entry-point.md) — `defineTracker()` factory entry point
- [ADR-0005](./adrs/ADR-0005-build-test-distribution-toolchain.md) — build, test, and distribution toolchain
- [ADR-0006](./adrs/ADR-0006-vitest-browser-mode.md) — behavioural tests run in a real browser
- [ADR-0007](./adrs/ADR-0007-standard-schema-event-validation.md) — custom events validated via Standard Schema
- [ADR-0008](./adrs/ADR-0008-defineevent-custom-event-dispatch.md) — `defineEvent()` with DOM CustomEvent transport
- [ADR-0009](./adrs/ADR-0009-tracker-session-context.md) — session context enriches events at the tracker
- [ADR-0010](./adrs/ADR-0010-buffered-transport-sink.md) — buffered delivery via an optional transport sink
- [ADR-0011](./adrs/ADR-0011-derived-behaviours.md) — derived behaviours from captured event streams
- [ADR-0012](./adrs/ADR-0012-pointer-event-fundamentals.md) — Pointer Events are the pointer-capture primitive
- [ADR-0013](./adrs/ADR-0013-value-free-form-capture.md) — form fundamentals capture structure, never values
- [ADR-0014](./adrs/ADR-0014-mutation-page-response-fundamental.md) — a mutation fundamental reports page response

## Development

```sh
pnpm install
pnpm test        # behavioural tests in real chromium (vitest browser mode)
pnpm typecheck   # tsc --noEmit
pnpm build       # tsdown → dist/ (ESM + d.ts)
```

## License

[MIT](./LICENSE)
