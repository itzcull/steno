import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction } from '../types'

export interface ReadingDepthOptions {
  /** Depth milestones to report, as fractions of the scrollable extent. */
  milestones?: number[]
}

const DEFAULT_MILESTONES = [0.25, 0.5, 0.75, 1]

/**
 * Derives reading depth from the captured scroll stream (ADR-0011): each
 * milestone reports once per scroll target as the reader passes it, read
 * straight from the scroll event's `progress` ratio. Depth is monotone —
 * scrolling back up does not reset reached milestones.
 */
export function readingDepth(options: ReadingDepthOptions = {}): Interaction {
  const { milestones = DEFAULT_MILESTONES } = options
  const ordered = [...milestones].sort((a, b) => a - b)
  return {
    name: 'reading-depth',
    requires: ['scroll'],
    setup({ emit, observe }) {
      const reached = new Map<Element | null, Set<number>>()

      return observe((event) => {
        if (event.type !== 'scroll') return
        const { progress } = event.detail as { progress: number }
        let seen = reached.get(event.target)
        if (seen === undefined) {
          seen = new Set()
          reached.set(event.target, seen)
        }
        for (const milestone of ordered) {
          if (progress < milestone || seen.has(milestone)) continue
          seen.add(milestone)
          emit({
            type: 'reading-depth',
            target: event.target,
            detail: {
              milestone,
              progress,
              evidence: [serializeInteractionEvent(event)],
            },
          })
        }
      })
    },
  }
}
