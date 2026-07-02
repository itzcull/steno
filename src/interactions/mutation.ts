import type { Interaction } from '../types'

export interface MutationOptions {
  /**
   * Minimum milliseconds between reports. The first batch in a window
   * reports immediately; further batches accumulate into one trailing
   * report, so a page response is never silently dropped (ADR-0014).
   */
  sampleInterval?: number
}

const DEFAULT_SAMPLE_INTERVAL = 200

interface MutationCounts {
  nodesAdded: number
  nodesRemoved: number
  attributesChanged: number
}

function countRecords(records: MutationRecord[]): MutationCounts {
  const counts = { nodesAdded: 0, nodesRemoved: 0, attributesChanged: 0 }
  for (const record of records) {
    counts.nodesAdded += record.addedNodes.length
    counts.nodesRemoved += record.removedNodes.length
    if (record.type === 'attributes') counts.attributesChanged += 1
  }
  return counts
}

/**
 * Captures the page responding — DOM mutations under the observed root —
 * as sampled, structure-only counts (ADR-0014). Never node content or
 * attribute values. Feeds response-aware derivations such as `deadClick()`.
 * No-op when the root is not a Node (e.g. a window).
 */
export function mutation(options: MutationOptions = {}): Interaction {
  const { sampleInterval = DEFAULT_SAMPLE_INTERVAL } = options
  return {
    name: 'mutation',
    setup({ root, emit }) {
      if (!(root instanceof Node)) return () => {}

      let lastEmitAt = -Infinity
      let trailing: ReturnType<typeof setTimeout> | undefined
      let pending: MutationCounts = { nodesAdded: 0, nodesRemoved: 0, attributesChanged: 0 }

      const emitCounts = (counts: MutationCounts) => {
        // target is null: a batch spans many nodes, and picking one would
        // misattribute it (ADR-0014).
        emit({ type: 'dom-mutation', target: null, detail: { ...counts } })
      }

      const observer = new MutationObserver((records) => {
        const counts = countRecords(records)
        const now = performance.now()
        if (now - lastEmitAt >= sampleInterval) {
          lastEmitAt = now
          emitCounts(counts)
          return
        }
        pending.nodesAdded += counts.nodesAdded
        pending.nodesRemoved += counts.nodesRemoved
        pending.attributesChanged += counts.attributesChanged
        if (trailing === undefined) {
          trailing = setTimeout(() => {
            trailing = undefined
            lastEmitAt = performance.now()
            const counts = pending
            pending = { nodesAdded: 0, nodesRemoved: 0, attributesChanged: 0 }
            emitCounts(counts)
          }, sampleInterval - (now - lastEmitAt))
        }
      })

      observer.observe(root, { childList: true, subtree: true, attributes: true })
      return () => {
        observer.disconnect()
        if (trailing !== undefined) clearTimeout(trailing)
      }
    },
  }
}
