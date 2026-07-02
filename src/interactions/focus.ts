import type { Interaction } from '../types'

/**
 * Captures elements gaining and losing focus within the observed root,
 * emitted as `focus` and `blur` events. Listens to `focusin`/`focusout`
 * (the bubbling variants) in the capture phase. The detail is empty —
 * the target element is the signal (ADR-0013).
 */
export function focus(): Interaction {
  return {
    name: 'focus',
    setup({ root, emit }) {
      const emitFocus = (type: string) => (event: Event) => {
        emit({
          type,
          target: event.target instanceof Element ? event.target : null,
          detail: {},
        })
      }
      const onFocusIn = emitFocus('focus')
      const onFocusOut = emitFocus('blur')
      root.addEventListener('focusin', onFocusIn, { capture: true })
      root.addEventListener('focusout', onFocusOut, { capture: true })
      return () => {
        root.removeEventListener('focusin', onFocusIn, { capture: true })
        root.removeEventListener('focusout', onFocusOut, { capture: true })
      }
    },
  }
}
