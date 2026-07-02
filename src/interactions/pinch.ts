import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface PinchOptions {
  /**
   * Minimum separation change, as a fraction of the initial separation,
   * to qualify — 0.2 means the fingers must end at least 20% closer
   * (pinch) or farther apart (spread).
   */
  threshold?: number
}

export type SpreadOptions = PinchOptions

const DEFAULT_THRESHOLD = 0.2

interface TouchPosition {
  x: number
  y: number
  down: InteractionEvent<object>
}

interface SeparationGesture {
  ids: [number, number]
  downs: [InteractionEvent<object>, InteractionEvent<object>]
  initialSeparation: number
  startedAt: number
}

function separationGesture(
  type: 'pinch' | 'spread',
  qualifies: (scale: number, threshold: number) => boolean,
  options: PinchOptions,
): Interaction {
  const { threshold = DEFAULT_THRESHOLD } = options
  return {
    name: type,
    requires: ['pointer'],
    setup({ emit, observe }) {
      const touches = new Map<number, TouchPosition>()
      let gesture: SeparationGesture | null = null

      return observe((event) => {
        const { x, y, pointerId, pointerType } = event.detail as {
          x: number
          y: number
          pointerId: number
          pointerType: string
        }
        if (event.type === 'pointer-down') {
          if (pointerType !== 'touch') return
          touches.set(pointerId, { x, y, down: event })
          if (gesture !== null || touches.size !== 2) return
          const [a, b] = [...touches.entries()]
          if (a === undefined || b === undefined) return
          const initialSeparation = Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y)
          if (initialSeparation === 0) return
          gesture = {
            ids: [a[0], b[0]],
            downs: [a[1].down, b[1].down],
            initialSeparation,
            startedAt: event.timestamp,
          }
          return
        }
        if (event.type === 'pointer-move') {
          const touch = touches.get(pointerId)
          if (touch !== undefined) {
            touch.x = x
            touch.y = y
          }
          return
        }
        if (event.type !== 'pointer-up' && event.type !== 'pointer-cancel') return
        const touch = touches.get(pointerId)
        if (touch !== undefined) {
          touch.x = x
          touch.y = y
        }
        // pointer-cancel completes the gesture too: the browser taking over
        // for native zoom is the strongest evidence the user pinched.
        if (gesture !== null && gesture.ids.includes(pointerId)) {
          const [first, second] = gesture.ids
          const a = touches.get(first)
          const b = touches.get(second)
          if (a !== undefined && b !== undefined) {
            const scale = Math.hypot(a.x - b.x, a.y - b.y) / gesture.initialSeparation
            if (qualifies(scale, threshold)) {
              emit({
                type,
                target: gesture.downs[0].target,
                detail: {
                  scale,
                  duration: event.timestamp - gesture.startedAt,
                  evidence: [...gesture.downs, event].map(serializeInteractionEvent),
                },
              })
            }
          }
          gesture = null
        }
        touches.delete(pointerId)
      })
    },
  }
}

/**
 * Derives pinches — two touches converging — from the captured pointer
 * stream (ADR-0011). The gesture completes when either finger lifts or the
 * platform cancels (native zoom takeover); `scale` is the final separation
 * over the initial one.
 */
export function pinch(options: PinchOptions = {}): Interaction {
  return separationGesture('pinch', (scale, threshold) => scale <= 1 - threshold, options)
}

/**
 * Derives spreads — two touches diverging — from the captured pointer
 * stream (ADR-0011). The mirror of `pinch()`.
 */
export function spread(options: SpreadOptions = {}): Interaction {
  return separationGesture('spread', (scale, threshold) => scale >= 1 + threshold, options)
}
