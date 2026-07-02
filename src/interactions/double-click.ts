import type { Interaction } from '../types'

/**
 * Captures double-click interactions anywhere within the observed root.
 */
export function doubleClick(): Interaction {
  return {
    name: 'double-click',
    setup({ root, emit }) {
      const onDoubleClick = (event: Event) => {
        const { target, clientX, clientY, button } = event as MouseEvent
        emit({
          type: 'double-click',
          target: target instanceof Element ? target : null,
          detail: { x: clientX, y: clientY, button },
        })
      }
      root.addEventListener('dblclick', onDoubleClick, { capture: true })
      return () => root.removeEventListener('dblclick', onDoubleClick, { capture: true })
    },
  }
}
