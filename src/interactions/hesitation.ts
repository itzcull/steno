import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface HesitationOptions {
  /** Dwell, in milliseconds, on a field without a change that qualifies. */
  dwell?: number
}

const DEFAULT_DWELL = 5_000

/**
 * Derives hesitation — a long focus dwell that produces no change, a
 * friction signal — from the captured focus and change streams (ADR-0011).
 * Computed at blur, so it needs no timers; a mid-dwell realtime variant is
 * a future option.
 */
export function hesitation(options: HesitationOptions = {}): Interaction {
  const { dwell = DEFAULT_DWELL } = options
  return {
    name: 'hesitation',
    requires: ['focus', 'change'],
    setup({ emit, observe }) {
      let visit: { focus: InteractionEvent<object>; changed: boolean } | null = null

      return observe((event) => {
        if (event.type === 'focus') {
          visit = { focus: event, changed: false }
          return
        }
        if (visit === null || event.target !== visit.focus.target) return
        if (event.type === 'change') {
          visit.changed = true
          return
        }
        if (event.type !== 'blur') return
        const duration = event.timestamp - visit.focus.timestamp
        const { focus, changed } = visit
        visit = null
        if (changed || duration < dwell) return
        emit({
          type: 'hesitation',
          target: event.target,
          detail: {
            duration,
            evidence: [focus, event].map(serializeInteractionEvent),
          },
        })
      })
    },
  }
}
