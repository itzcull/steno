# ADR-0012: Pointer Events are the pointer-capture primitive

## Status

Accepted

## Metadata

- Date: 2026-07-02
- Deciders: Will Cullen
- Confidence: High
- Related: ADR-0002, ADR-0003, ADR-0011

## Context

The founding goal names "clicks, touches, multi touch etc." as capturable interactions, and
ADR-0011's drag/flick/pinch derivations wait on a fundamental that reports where pointers
go down, move, and lift. The web platform offers three overlapping stacks for this: Mouse
Events (desktop-only vocabulary), Touch Events (touch-only, carries `touches` lists), and
Pointer Events (one vocabulary unifying mouse, touch, and pen, one event per contact point
with a `pointerId`). Whichever stack the fundamentals build on determines the event shapes
every derivation and every subscriber consumes.

A second force: move streams fire at input-device frequency (60–120 Hz). A fundamental that
forwards every `pointermove` floods subscribers and transports by default.

## Decision Drivers

- One normalized stream that derivations (ADR-0011) and subscribers consume, captured once
- Identical event shapes across mouse, touch, and pen — behaviour analytics should not fork
  on device class
- Touch/mouse duplicate-event compatibility firing (a tap also synthesizes mouse events)
  must not double-count interactions
- High-frequency move streams need a default that will not flood transports
- Zero dependencies (ADR-0002); Pointer Events ship in every browser Steno targets
  (all evergreen browsers; Safari since 13)

## Considered Options

- One `pointer()` fundamental on the Pointer Events API
- Separate `mouse()`, `touch()`, `multiTouch()` fundamentals on the legacy stacks
- Both stacks captured with runtime deduplication

## Option Analysis

### Option 1: One `pointer()` on Pointer Events (chosen)

Good:
- One capture layer, one normalized shape; `pointerType` distinguishes device class when a
  consumer cares
- Multi-touch is inherent: each finger is a pointer with its own `pointerId`, so
  `multiTouch()` becomes a derivation over concurrent pointers (ADR-0011), not a fundamental
- No compatibility-event double counting: a tap is one pointer sequence

Bad:
- Touch-specific niceties (contact radius, `touches` list snapshots) are not surfaced
- Pressure/tilt (pen) omitted from the initial detail shape

### Option 2: Separate mouse()/touch()/multiTouch() fundamentals

Good:
- Vocabulary matches the founding sentence literally

Bad:
- Two capture layers re-implementing the same normalization; derivations must merge them
- A tap fires both touch and synthesized mouse events — every consumer inherits the
  deduplication problem
- `multiTouch()` as a fundamental duplicates exactly the pattern-over-stream work ADR-0011
  assigns to derivations

### Option 3: Both stacks with runtime dedupe

Good:
- Maximum device detail

Bad:
- The dedupe heuristics are the hardest part of legacy input handling; all cost, and Pointer
  Events already solved it in the platform

## Decision

Pointer-based fundamentals build on the Pointer Events API. One factory, `pointer()`, emits:

- `pointer-down`, `pointer-up` — with `{ x, y, pointerId, pointerType, isPrimary, button }`
- `pointer-cancel` — the platform aborted the gesture (scroll takeover, palm rejection)
- `pointer-move` — **opt-in** (`pointer({ moves: true })`), sampled per pointer at most once
  per `moveInterval` milliseconds (default 50) so trajectories are available to derivations
  without flooding subscribers at device frequency

This supersedes the earlier plan of `touch()` and `multiTouch()` fundamentals: touches are
pointers with `pointerType: 'touch'`, and multi-touch is a pattern over concurrent
`pointerId`s — a derivation candidate under ADR-0011.

Event `type` values are kebab-case (`pointer-down`), setting the convention for multi-word
event types.

## Consequences

Positive:
- Drag, flick, pinch, and multi-touch derivations all consume one already-normalized stream
- Device-class analytics comes free via `pointerType`

Negative:
- Pen/touch nuance (pressure, tilt, contact size) is unavailable until the detail shape
  grows deliberately
- Consumers wanting raw unsampled moves must lower `moveInterval` to 0 explicitly

Neutral:
- `click()` remains a separate fundamental: the platform's `click` is a higher-level
  semantic (down+up on the same target, keyboard-activatable) worth capturing as such

## Confirmation

Behavioural tests drive a real Chromium with PointerEvents and assert the emitted shapes,
the moves-off default, and per-pointer sampling. `src/` contains no `touchstart`/`mousedown`
listeners.

## Reevaluation Triggers

- A derivation needs pressure/tilt/contact-size (would grow the detail shape)
- Field evidence of Pointer Event gaps on a supported browser
- Demand for raw uncoalesced move streams (`getCoalescedEvents`)
