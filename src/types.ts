/**
 * Session-prevalent properties stamped onto every event (ADR-0009).
 * Values must be plain, JSON-serializable data.
 */
export type TrackerContext = Record<string, unknown>

/**
 * A normalized record of a user interaction, delivered to tracker subscribers.
 */
export interface InteractionEvent {
  /** Interaction that produced the event, e.g. `"click"`. */
  type: string
  /** Element the user interacted with, when the interaction has one. */
  target: Element | null
  /** Milliseconds since the Unix epoch at the moment the interaction was captured. */
  timestamp: number
  /** Interaction-specific data, e.g. pointer coordinates. */
  detail: Record<string, unknown>
  /** Snapshot of the tracker's session context at capture time (ADR-0009). */
  context: TrackerContext
}

/**
 * Handed to an interaction's `setup` when the tracker starts.
 */
export interface InteractionContext {
  /** Root the tracker observes; interactions attach their listeners here. */
  root: EventTarget
  /** Report a captured interaction to the tracker's subscribers. */
  emit: (event: Omit<InteractionEvent, 'timestamp' | 'context'>) => void
}

/**
 * The composable unit of capture behaviour. Created by factory functions such
 * as `click()` and passed to `defineTracker` (see ADR-0003).
 */
export interface Interaction {
  /** Unique name, conventionally matching the `type` of the events it emits. */
  name: string
  /** Attach DOM listeners and return a cleanup that detaches them. */
  setup: (context: InteractionContext) => () => void
}

export type InteractionEventListener = (event: InteractionEvent) => void

export interface TrackerOptions {
  /** Interactions to capture, composed like middleware. */
  interactions: Interaction[]
  /** Initial, static context (e.g. app name); `clearContext()` restores it. */
  context?: TrackerContext
}

export interface StartOptions {
  /** Root to observe. Defaults to `document`. */
  root?: EventTarget
}

/**
 * A configured tracker instance returned by `defineTracker` (see ADR-0004).
 */
export interface Tracker {
  /** Attach the composed interactions' listeners. No-op if already started. */
  start: (options?: StartOptions) => void
  /** Detach all listeners. Subscriptions are retained. No-op if not started. */
  stop: () => void
  /** Register a listener for interaction events. Returns an unsubscribe function. */
  subscribe: (listener: InteractionEventListener) => () => void
  /** Shallow-merge session context; an `undefined` value removes that key (ADR-0009). */
  setContext: (context: TrackerContext) => void
  /** Reset context to the initial `context` option. */
  clearContext: () => void
}
