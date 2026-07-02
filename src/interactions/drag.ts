import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface DragOptions {
  /** Minimum displacement, in pixels, for a gesture to qualify as a drag. */
  minDistance?: number
}

const DEFAULT_MIN_DISTANCE = 8

interface PointerPoint {
  x: number
  y: number
}

interface Gesture {
  down: InteractionEvent<object>
  origin: PointerPoint
  last: PointerPoint & { timestamp: number }
  extent: number
  moves: number
}

function pointOf(event: InteractionEvent<object>): PointerPoint & { pointerId: number } {
  return event.detail as { x: number; y: number; pointerId: number }
}

function distanceBetween(a: PointerPoint, b: PointerPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Derives drags from the captured pointer stream (ADR-0011): a press that
 * travels beyond a distance threshold before release. Trajectory features
 * come from `pointer-move` samples when `pointer({ moves: true })` is
 * composed; without moves the drag degrades gracefully to its net
 * down-to-up displacement.
 */
export function drag(options: DragOptions = {}): Interaction {
  const { minDistance = DEFAULT_MIN_DISTANCE } = options
  return {
    name: 'drag',
    requires: ['pointer'],
    setup({ emit, observe }) {
      const gestures = new Map<number, Gesture>()

      return observe((event) => {
        if (event.type === 'pointer-down') {
          const { x, y, pointerId } = pointOf(event)
          gestures.set(pointerId, {
            down: event,
            origin: { x, y },
            last: { x, y, timestamp: event.timestamp },
            extent: 0,
            moves: 0,
          })
          return
        }
        if (event.type === 'pointer-move') {
          const { x, y, pointerId } = pointOf(event)
          const gesture = gestures.get(pointerId)
          if (gesture === undefined) return
          gesture.extent = Math.max(gesture.extent, distanceBetween(gesture.origin, { x, y }))
          gesture.moves += 1
          gesture.last = { x, y, timestamp: event.timestamp }
          return
        }
        if (event.type === 'pointer-cancel') {
          // The platform took the gesture over (scroll, palm rejection) —
          // that is a scroll's story to tell, not a drag.
          gestures.delete(pointOf(event).pointerId)
          return
        }
        if (event.type !== 'pointer-up') return
        const { x, y, pointerId } = pointOf(event)
        const gesture = gestures.get(pointerId)
        if (gesture === undefined) return
        gestures.delete(pointerId)

        const release = { x, y }
        const distance = distanceBetween(gesture.origin, release)
        const extent = Math.max(gesture.extent, distance)
        if (extent < minDistance) return

        const duration = event.timestamp - gesture.down.timestamp
        const releaseInterval = Math.max(1, event.timestamp - gesture.last.timestamp)
        emit({
          type: 'drag',
          target: gesture.down.target,
          detail: {
            dx: x - gesture.origin.x,
            dy: y - gesture.origin.y,
            distance,
            extent,
            duration,
            velocity: distanceBetween(gesture.last, release) / releaseInterval,
            moves: gesture.moves,
            evidence: [gesture.down, event].map(serializeInteractionEvent),
          },
        })
      })
    },
  }
}
