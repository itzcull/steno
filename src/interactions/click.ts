import type { Interaction } from '../types'

/**
 * Captures click interactions anywhere within the observed root.
 */
export function click(): Interaction {
  return {
    name: 'click',
    setup({ root, emit }) {
      const onClick = (event: Event) => {
        const { target, clientX, clientY, button } = event as MouseEvent
        emit({
          type: 'click',
          target: target instanceof Element ? target : null,
          detail: { x: clientX, y: clientY, button },
        })
      }
      // Capture phase, so application handlers calling stopPropagation()
      // cannot hide interactions from analytics.
      root.addEventListener('click', onClick, { capture: true })
      return () => root.removeEventListener('click', onClick, { capture: true })
    },
  }
}
