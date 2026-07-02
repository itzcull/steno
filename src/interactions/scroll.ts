import type { Interaction } from '../types'

export interface ScrollOptions {
  /**
   * Minimum milliseconds between reports during continuous scrolling. The
   * first scroll reports immediately; the final position of a burst is
   * reported when the window elapses, so depth is never lost to sampling.
   */
  sampleInterval?: number
}

const DEFAULT_SAMPLE_INTERVAL = 200

interface ScrollPosition {
  target: Element | null
  x: number
  y: number
}

function positionOf(eventTarget: EventTarget | null): ScrollPosition {
  if (eventTarget instanceof Document) {
    const view = eventTarget.defaultView
    return {
      target: eventTarget.scrollingElement,
      x: view?.scrollX ?? 0,
      y: view?.scrollY ?? 0,
    }
  }
  if (eventTarget instanceof Element) {
    return { target: eventTarget, x: eventTarget.scrollLeft, y: eventTarget.scrollTop }
  }
  return { target: null, x: 0, y: 0 }
}

/**
 * Captures scrolling of the page and of scrollable containers within the
 * observed root. Reports are sampled: scroll events fire per frame, so the
 * raw stream would flood subscribers.
 */
export function scroll(options: ScrollOptions = {}): Interaction {
  const { sampleInterval = DEFAULT_SAMPLE_INTERVAL } = options
  return {
    name: 'scroll',
    setup({ root, emit }) {
      let lastEmitAt = -Infinity
      let trailing: ReturnType<typeof setTimeout> | undefined
      let pendingTarget: EventTarget | null = null

      const emitScroll = (eventTarget: EventTarget | null) => {
        // Position is read at report time, so a trailing report carries the
        // burst's final depth rather than a stale intermediate one.
        const { target, x, y } = positionOf(eventTarget)
        emit({ type: 'scroll', target, detail: { x, y } })
      }

      const onScroll = (event: Event) => {
        const now = performance.now()
        if (now - lastEmitAt >= sampleInterval) {
          lastEmitAt = now
          emitScroll(event.target)
          return
        }
        pendingTarget = event.target
        if (trailing === undefined) {
          trailing = setTimeout(() => {
            trailing = undefined
            lastEmitAt = performance.now()
            emitScroll(pendingTarget)
          }, sampleInterval - (now - lastEmitAt))
        }
      }

      // Scroll events do not bubble, but the capture phase still descends
      // through ancestors, so one listener at the root sees every container.
      root.addEventListener('scroll', onScroll, { capture: true })
      return () => {
        root.removeEventListener('scroll', onScroll, { capture: true })
        if (trailing !== undefined) clearTimeout(trailing)
      }
    },
  }
}
