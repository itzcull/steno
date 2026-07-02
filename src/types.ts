/**
 * Session-prevalent properties stamped onto every event (ADR-0009).
 * Values must be plain, JSON-serializable data. The default shape for
 * untyped trackers; supply your own via `defineTracker<TContext>()`.
 */
export type TrackerContext = Record<string, unknown>

/**
 * A normalized record of a user interaction, delivered to tracker subscribers.
 */
export interface InteractionEvent<TContext extends object = TrackerContext> {
  /** Interaction that produced the event, e.g. `"click"`. */
  type: string
  /** Element the user interacted with, when the interaction has one. */
  target: Element | null
  /** Milliseconds since the Unix epoch at the moment the interaction was captured. */
  timestamp: number
  /** Interaction-specific data, e.g. pointer coordinates. */
  detail: Record<string, unknown>
  /** Snapshot of the tracker's session context at capture time (ADR-0009). */
  context: TContext
}

/**
 * Handed to an interaction's `setup` when the tracker starts.
 */
export interface InteractionContext {
  /** Root the tracker observes; interactions attach their listeners here. */
  root: EventTarget
  /** Report a captured interaction to the tracker's subscribers. */
  emit: (event: Omit<InteractionEvent, 'timestamp' | 'context'>) => void
  /**
   * Observe every event the tracker captures — fundamentals and derived
   * alike, timestamp and context already stamped. Returns an unsubscribe.
   * The substrate for derived behaviours (ADR-0011); recognizers filter
   * the stream by `type`.
   */
  observe: (listener: (event: InteractionEvent<object>) => void) => () => void
}

/**
 * The composable unit of capture behaviour. Created by factory functions such
 * as `click()` and passed to `defineTracker` (see ADR-0003).
 */
export interface Interaction {
  /** Unique name, conventionally matching the `type` of the events it emits. */
  name: string
  /**
   * Names of interactions that must be composed alongside this one.
   * `defineTracker` throws when one is missing (ADR-0011).
   */
  requires?: string[]
  /** Attach DOM listeners and return a cleanup that detaches them. */
  setup: (context: InteractionContext) => () => void
}

export type InteractionEventListener<TContext extends object = TrackerContext> = (
  event: InteractionEvent<TContext>,
) => void

export interface TrackerOptions<TContext extends object = TrackerContext> {
  /** Interactions to capture, composed like middleware. */
  interactions: Interaction[]
  /**
   * Initial, static context (e.g. app name); `clearContext()` restores it.
   * `NoInfer` keeps `TContext` explicit-only: inferring it from this option
   * would reject later `setContext` keys (userId) absent at definition time.
   */
  context?: NoInfer<TContext>
}

export interface StartOptions {
  /** Root to observe. Defaults to `document`. */
  root?: EventTarget
}

/**
 * A configured tracker instance returned by `defineTracker` (see ADR-0004).
 */
export interface Tracker<TContext extends object = TrackerContext> {
  /** Attach the composed interactions' listeners. No-op if already started. */
  start: (options?: StartOptions) => void
  /** Detach all listeners. Subscriptions are retained. No-op if not started. */
  stop: () => void
  /** Register a listener for interaction events. Returns an unsubscribe function. */
  subscribe: (listener: InteractionEventListener<TContext>) => () => void
  /** Shallow-merge session context; an `undefined` value removes that key (ADR-0009). */
  setContext: (context: Partial<TContext>) => void
  /** Reset context to the initial `context` option. */
  clearContext: () => void
}
