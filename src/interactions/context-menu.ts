import type { Interaction } from '../types'

/**
 * Captures context-menu summons (right-click, long-press) anywhere within
 * the observed root — intent to copy, save, or inspect. Captured in the
 * capture phase, so apps that suppress the menu still register the attempt.
 */
export function contextMenu(): Interaction {
  return {
    name: 'context-menu',
    setup({ root, emit }) {
      const onContextMenu = (event: Event) => {
        const { target, clientX, clientY, button } = event as MouseEvent
        emit({
          type: 'context-menu',
          target: target instanceof Element ? target : null,
          detail: { x: clientX, y: clientY, button },
        })
      }
      root.addEventListener('contextmenu', onContextMenu, { capture: true })
      return () => root.removeEventListener('contextmenu', onContextMenu, { capture: true })
    },
  }
}
