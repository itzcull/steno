import type { Interaction } from '../types'

export interface PointerOptions {
  /**
   * Capture `pointer-move` events. Off by default: move streams fire at
   * input-device frequency and would flood subscribers (ADR-0012).
   */
  moves?: boolean
  /**
   * Minimum milliseconds between captured moves, sampled per pointer.
   * `0` captures every movement.
   */
  moveInterval?: number
}

const DEFAULT_MOVE_INTERVAL = 50

/**
 * Captures pointer interactions — mouse, touch, and pen unified — within the
 * observed root (ADR-0012). Emits `pointer-down`, `pointer-up`,
 * `pointer-cancel`, and optionally sampled `pointer-move` events.
 */
export function pointer(options: PointerOptions = {}): Interaction {
  const { moves = false, moveInterval = DEFAULT_MOVE_INTERVAL } = options
  return {
    name: 'pointer',
    setup({ root, emit }) {
      const lastMoveAt = new Map<number, number>()

      const describe = (event: PointerEvent) => ({
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        isPrimary: event.isPrimary,
      })

      const emitPointer = (type: string, event: Event, extra?: Record<string, unknown>) => {
        const pointerEvent = event as PointerEvent
        emit({
          type,
          target: pointerEvent.target instanceof Element ? pointerEvent.target : null,
          detail: { ...describe(pointerEvent), ...extra },
        })
      }

      const onDown = (event: Event) => {
        emitPointer('pointer-down', event, { button: (event as PointerEvent).button })
      }
      const onUp = (event: Event) => {
        lastMoveAt.delete((event as PointerEvent).pointerId)
        emitPointer('pointer-up', event, { button: (event as PointerEvent).button })
      }
      const onCancel = (event: Event) => {
        lastMoveAt.delete((event as PointerEvent).pointerId)
        emitPointer('pointer-cancel', event)
      }
      const onMove = (event: Event) => {
        const { pointerId, timeStamp } = event as PointerEvent
        const last = lastMoveAt.get(pointerId)
        if (last !== undefined && timeStamp - last < moveInterval) return
        lastMoveAt.set(pointerId, timeStamp)
        emitPointer('pointer-move', event)
      }

      // Capture phase, so application handlers calling stopPropagation()
      // cannot hide interactions from analytics.
      root.addEventListener('pointerdown', onDown, { capture: true })
      root.addEventListener('pointerup', onUp, { capture: true })
      root.addEventListener('pointercancel', onCancel, { capture: true })
      if (moves) root.addEventListener('pointermove', onMove, { capture: true })
      return () => {
        root.removeEventListener('pointerdown', onDown, { capture: true })
        root.removeEventListener('pointerup', onUp, { capture: true })
        root.removeEventListener('pointercancel', onCancel, { capture: true })
        if (moves) root.removeEventListener('pointermove', onMove, { capture: true })
      }
    },
  }
}
