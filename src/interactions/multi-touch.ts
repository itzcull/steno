import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface MultiTouchOptions {
  /** Concurrent touch points that qualify as multi-touch. */
  touches?: number
}

const DEFAULT_TOUCHES = 2

/**
 * Derives multi-touch from the captured pointer stream (ADR-0011): touches
 * are pointers with `pointerType: 'touch'`, so multi-touch is N concurrent
 * touch `pointerId`s (ADR-0012). Emits one `multi-touch` per touch episode —
 * lifting a finger and re-touching does not re-report until all touches lift.
 */
export function multiTouch(options: MultiTouchOptions = {}): Interaction {
  const { touches = DEFAULT_TOUCHES } = options
  return {
    name: 'multi-touch',
    requires: ['pointer'],
    setup({ emit, observe }) {
      const active = new Map<number, InteractionEvent<object>>()
      let reported = false

      return observe((event) => {
        const { pointerId, pointerType } = event.detail as {
          pointerId?: number
          pointerType?: string
        }
        if (pointerId === undefined) return
        if (event.type === 'pointer-down' && pointerType === 'touch') {
          active.set(pointerId, event)
          if (reported || active.size < touches) return
          reported = true
          emit({
            type: 'multi-touch',
            target: event.target,
            detail: {
              touches: active.size,
              evidence: [...active.values()].map(serializeInteractionEvent),
            },
          })
          return
        }
        if (event.type === 'pointer-up' || event.type === 'pointer-cancel') {
          active.delete(pointerId)
          if (active.size === 0) reported = false
        }
      })
    },
  }
}
