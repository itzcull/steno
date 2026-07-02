import { CUSTOM_EVENT_TYPE, type CustomEventWireDetail } from '../custom-event-wire'
import type { Interaction } from '../types'

/**
 * Captures events dispatched by defineEvent() within the observed root.
 */
export function customEvents(): Interaction {
  return {
    name: 'custom-events',
    setup({ root, emit }) {
      const onEvent = (event: Event) => {
        const { name, payload } = (event as CustomEvent<CustomEventWireDetail>).detail
        emit({
          type: name,
          target: event.target instanceof Element ? event.target : null,
          detail: payload,
        })
      }
      root.addEventListener(CUSTOM_EVENT_TYPE, onEvent, { capture: true })
      return () => root.removeEventListener(CUSTOM_EVENT_TYPE, onEvent, { capture: true })
    },
  }
}
