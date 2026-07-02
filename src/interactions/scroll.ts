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
  progress: number
}

/**
 * How far down the scrollable extent the viewport bottom has reached, 0–1.
 * Captured here so depth derivations stay DOM-free (ADR-0011).
 */
function progressOf(top: number, viewport: number, extent: number): number {
  if (extent <= viewport) return 1
  return Math.min(1, (top + viewport) / extent)
}

function positionOf(eventTarget: EventTarget | null): ScrollPosition {
  if (eventTarget instanceof Document) {
    const view = eventTarget.defaultView
    const scroller = eventTarget.scrollingElement
    const y = view?.scrollY ?? 0
    return {
      target: scroller,
      x: view?.scrollX ?? 0,
      y,
      progress: progressOf(y, view?.innerHeight ?? 0, scroller?.scrollHeight ?? 0),
    }
  }
  if (eventTarget instanceof Element) {
    return {
      target: eventTarget,
      x: eventTarget.scrollLeft,
      y: eventTarget.scrollTop,
      progress: progressOf(eventTarget.scrollTop, eventTarget.clientHeight, eventTarget.scrollHeight),
    }
  }
  return { target: null, x: 0, y: 0, progress: 0 }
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
        const { target, x, y, progress } = positionOf(eventTarget)
        emit({ type: 'scroll', target, detail: { x, y, progress } })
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
