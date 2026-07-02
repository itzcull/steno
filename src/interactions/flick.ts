import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction } from '../types'

export interface FlickOptions {
  /** Minimum release velocity, in pixels per millisecond. */
  minVelocity?: number
  /** Maximum gesture duration, in milliseconds. */
  maxDuration?: number
}

const DEFAULT_MIN_VELOCITY = 0.5
const DEFAULT_MAX_DURATION = 300

type FlickDirection = 'up' | 'down' | 'left' | 'right'

function directionOf(dx: number, dy: number): FlickDirection {
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left'
  return dy >= 0 ? 'down' : 'up'
}

/**
 * Derives flicks — short drags released at high velocity — from captured
 * `drag` events, a derivation over a derivation (ADR-0011). The drag itself
 * is the evidence.
 */
export function flick(options: FlickOptions = {}): Interaction {
  const { minVelocity = DEFAULT_MIN_VELOCITY, maxDuration = DEFAULT_MAX_DURATION } = options
  return {
    name: 'flick',
    requires: ['drag'],
    setup({ emit, observe }) {
      return observe((event) => {
        if (event.type !== 'drag') return
        const { dx, dy, velocity, duration } = event.detail as {
          dx: number
          dy: number
          velocity: number
          duration: number
        }
        if (velocity < minVelocity || duration > maxDuration) return
        emit({
          type: 'flick',
          target: event.target,
          detail: {
            direction: directionOf(dx, dy),
            dx,
            dy,
            velocity,
            duration,
            evidence: [serializeInteractionEvent(event)],
          },
        })
      })
    },
  }
}
