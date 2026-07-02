import type {
  InteractionContext,
  InteractionEvent,
  InteractionEventListener,
  StartOptions,
  Tracker,
  TrackerContext,
  TrackerOptions,
} from './types'

/**
 * Compose interactions into a tracker. Construction is side-effect free and
 * DOM-safe; listeners attach only when `start()` is called (see ADR-0004).
 */
export function defineTracker<TContext extends object = TrackerContext>(
  options: TrackerOptions<TContext>,
): Tracker<TContext> {
  const { interactions, context: initialContext } = options

  // Fail fast: a derivation without its feed captures nothing (ADR-0011).
  const composed = new Set(interactions.map((interaction) => interaction.name))
  for (const interaction of interactions) {
    for (const required of interaction.requires ?? []) {
      if (!composed.has(required)) {
        throw new Error(
          `[steno] interaction "${interaction.name}" requires "${required}" to be composed; add it to the tracker's interactions`,
        )
      }
    }
  }

  const listeners = new Set<InteractionEventListener<TContext>>()
  const observers = new Set<(event: InteractionEvent<object>) => void>()
  let cleanups: Array<() => void> | null = null
  let context: TrackerContext = { ...initialContext }

  const emit: InteractionContext['emit'] = (event) => {
    // Snapshot: later setContext calls must not alter delivered events (ADR-0009).
    const interactionEvent = {
      ...event,
      timestamp: Date.now(),
      context: { ...context } as TContext,
    }
    for (const listener of listeners) {
      listener(interactionEvent)
    }
    // Observers run after subscribers so a fundamental reaches subscribers
    // before any event derived from it (ADR-0011).
    for (const observer of observers) {
      observer(interactionEvent)
    }
  }

  const observe: InteractionContext['observe'] = (listener) => {
    observers.add(listener)
    return () => {
      observers.delete(listener)
    }
  }

  return {
    start(startOptions: StartOptions = {}) {
      if (cleanups !== null) return
      const root = startOptions.root ?? document
      cleanups = interactions.map((interaction) => interaction.setup({ root, emit, observe }))
    },
    stop() {
      if (cleanups === null) return
      for (const cleanup of cleanups) {
        cleanup()
      }
      cleanups = null
      // Observers only live between start and stop; clearing here keeps a
      // restart from double-observing even if a cleanup forgot to unsubscribe.
      observers.clear()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    setContext(patch) {
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) {
          delete context[key]
        } else {
          context[key] = value
        }
      }
    },
    clearContext() {
      context = { ...initialContext }
    },
  }
}
