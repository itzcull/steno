import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface ScrollThrashOptions {
  /** Direction reversals within the window that qualify as thrashing. */
  reversals?: number
  /** Window, in milliseconds, that must contain the reversals. */
  within?: number
}

const DEFAULT_REVERSALS = 3
const DEFAULT_WITHIN = 2_000

interface ThrashState {
  lastY: number
  lastDirection: number
  lastReversalAt: number
  reversals: InteractionEvent<object>[]
  reported: boolean
}

/**
 * Derives scroll thrash — rapid direction reversals, the signature of
 * searching without finding — from the captured scroll stream (ADR-0011).
 * Emits one `scroll-thrash` per sustained episode, per scroll target.
 */
export function scrollThrash(options: ScrollThrashOptions = {}): Interaction {
  const { reversals = DEFAULT_REVERSALS, within = DEFAULT_WITHIN } = options
  return {
    name: 'scroll-thrash',
    requires: ['scroll'],
    setup({ emit, observe }) {
      const states = new Map<Element | null, ThrashState>()

      return observe((event) => {
        if (event.type !== 'scroll') return
        const { y } = event.detail as { y: number }
        const state = states.get(event.target)
        if (state === undefined) {
          states.set(event.target, {
            lastY: y,
            lastDirection: 0,
            lastReversalAt: 0,
            reversals: [],
            reported: false,
          })
          return
        }
        const direction = Math.sign(y - state.lastY)
        if (direction === 0) return
        if (state.lastDirection !== 0 && direction !== state.lastDirection) {
          if (state.reported && event.timestamp - state.lastReversalAt > within) {
            state.reported = false
            state.reversals = []
          }
          state.reversals.push(event)
          const cutoff = event.timestamp - within
          state.reversals = state.reversals.filter((entry) => entry.timestamp >= cutoff)
          state.lastReversalAt = event.timestamp
          if (!state.reported && state.reversals.length >= reversals) {
            state.reported = true
            const first = state.reversals[0]
            emit({
              type: 'scroll-thrash',
              target: event.target,
              detail: {
                reversals: state.reversals.length,
                duration: event.timestamp - (first?.timestamp ?? event.timestamp),
                evidence: state.reversals.map(serializeInteractionEvent),
              },
            })
          }
        }
        state.lastDirection = direction
        state.lastY = y
      })
    },
  }
}
