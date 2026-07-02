import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction } from '../types'

export interface DeadClickOptions {
  /** How long, in milliseconds, to wait for a page response. */
  wait?: number
}

const DEFAULT_WAIT = 1_000

/**
 * Derives dead clicks — clicks the page never responds to — from the
 * captured click and dom-mutation streams (ADR-0011, ADR-0014). A scroll,
 * when composed, also counts as a response. Only the latest click is
 * monitored: rage-clicking a dead control is rageClick's story.
 */
export function deadClick(options: DeadClickOptions = {}): Interaction {
  const { wait = DEFAULT_WAIT } = options
  return {
    name: 'dead-click',
    requires: ['click', 'mutation'],
    setup({ emit, observe }) {
      let pending: ReturnType<typeof setTimeout> | undefined

      const cancel = () => {
        if (pending === undefined) return
        clearTimeout(pending)
        pending = undefined
      }

      const unobserve = observe((event) => {
        if (event.type === 'click') {
          cancel()
          pending = setTimeout(() => {
            pending = undefined
            emit({
              type: 'dead-click',
              target: event.target,
              detail: { waited: wait, evidence: [serializeInteractionEvent(event)] },
            })
          }, wait)
          return
        }
        if (event.type === 'dom-mutation' || event.type === 'scroll') cancel()
      })

      return () => {
        cancel()
        unobserve()
      }
    },
  }
}
