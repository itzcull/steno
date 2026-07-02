# Steno

Composable behavioural analytics interaction tracking for the web.

Steno captures user interactions — clicks, touches, multi-touch gestures — by composing
exactly the interactions you want to track, using a middleware-style API inspired by
[floating-ui](https://floating-ui.com/docs/middleware). Framework-agnostic, zero runtime
dependencies.

> **Status**: early development. The API below is the design target; only `click()` is
> implemented so far.

## Usage

Define a tracker once, import it anywhere:

```ts
// tracker.ts
import { click, defineTracker } from '@cullenlabs/steno'

export const tracker = defineTracker({
  interactions: [click()],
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

## Design goals

Design decisions are recorded as ADRs in [`adrs/`](./adrs):

- [ADR-0001](./adrs/ADR-0001-record-architecture-decisions.md) — record architecture decisions
- [ADR-0002](./adrs/ADR-0002-framework-agnostic-zero-dependency-core.md) — framework-agnostic, zero-dependency core
- [ADR-0003](./adrs/ADR-0003-composable-interaction-middleware-api.md) — interactions compose as middleware
- [ADR-0004](./adrs/ADR-0004-definetracker-factory-entry-point.md) — `defineTracker()` factory entry point
- [ADR-0005](./adrs/ADR-0005-build-test-distribution-toolchain.md) — build, test, and distribution toolchain
- [ADR-0006](./adrs/ADR-0006-vitest-browser-mode.md) — behavioural tests run in a real browser
- [ADR-0007](./adrs/ADR-0007-standard-schema-event-validation.md) — custom events validated via Standard Schema (proposed)
- [ADR-0008](./adrs/ADR-0008-defineevent-custom-event-dispatch.md) — `defineEvent()` with DOM CustomEvent transport (proposed)

## Development

```sh
pnpm install
pnpm test        # behavioural tests in real chromium (vitest browser mode)
pnpm typecheck   # tsc --noEmit
pnpm build       # tsdown → dist/ (ESM + d.ts)
```

## License

[MIT](./LICENSE)
