import type {
  InteractionContext,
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
  const listeners = new Set<InteractionEventListener<TContext>>()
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
  }

  return {
    start(startOptions: StartOptions = {}) {
      if (cleanups !== null) return
      const root = startOptions.root ?? document
      cleanups = interactions.map((interaction) => interaction.setup({ root, emit }))
    },
    stop() {
      if (cleanups === null) return
      for (const cleanup of cleanups) {
        cleanup()
      }
      cleanups = null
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
