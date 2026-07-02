import type {
  InteractionContext,
  InteractionEventListener,
  StartOptions,
  Tracker,
  TrackerOptions,
} from './types'

/**
 * Compose interactions into a tracker. Construction is side-effect free and
 * DOM-safe; listeners attach only when `start()` is called (see ADR-0004).
 */
export function defineTracker(options: TrackerOptions): Tracker {
  const { interactions } = options
  const listeners = new Set<InteractionEventListener>()
  let cleanups: Array<() => void> | null = null

  const emit: InteractionContext['emit'] = (event) => {
    const interactionEvent = { ...event, timestamp: Date.now() }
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
  }
}
