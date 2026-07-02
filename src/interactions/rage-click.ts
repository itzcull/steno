import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface RageClickOptions {
  /** Clicks on the same element that qualify as a rage click. */
  clicks?: number
  /** Window, in milliseconds, that must contain the qualifying clicks. */
  within?: number
}

const DEFAULT_CLICKS = 3
const DEFAULT_WITHIN = 800

/**
 * Derives rage clicks — repeated clicks on the same element in a tight
 * window, a frustration signal — from the captured click stream (ADR-0011).
 * Emits one `rage-click` per sustained burst, carrying serialized snapshots
 * of the constituent clicks as evidence.
 */
export function rageClick(options: RageClickOptions = {}): Interaction {
  const { clicks = DEFAULT_CLICKS, within = DEFAULT_WITHIN } = options
  return {
    name: 'rage-click',
    requires: ['click'],
    setup({ emit, observe }) {
      let streak: InteractionEvent<object>[] = []
      let reported = false

      return observe((event) => {
        if (event.type !== 'click') return
        if (streak.length > 0 && streak[0]?.target !== event.target) {
          streak = []
          reported = false
        }
        streak.push(event)
        const cutoff = event.timestamp - within
        const kept = streak.filter((entry) => entry.timestamp >= cutoff)
        // The burst ended: only the new click survives the window, so the
        // next threshold crossing is a fresh frustration episode.
        if (kept.length === 1 && streak.length > 1) reported = false
        streak = kept
        if (reported || streak.length < clicks) return
        reported = true
        emit({
          type: 'rage-click',
          target: event.target,
          detail: {
            clicks: streak.length,
            duration: event.timestamp - (streak[0]?.timestamp ?? event.timestamp),
            evidence: streak.map(serializeInteractionEvent),
          },
        })
      })
    },
  }
}
