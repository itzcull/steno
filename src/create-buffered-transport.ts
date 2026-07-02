import type { SerializedInteractionEvent } from './serialize-interaction-event'
import { serializeInteractionEvent } from './serialize-interaction-event'
import type { InteractionEvent } from './types'

export interface BufferedTransportOptions<TEntry = SerializedInteractionEvent> {
  /**
   * Called with each batch; endpoint, auth, and encoding are yours. The
   * outcome is ignored — delivery is at-most-once (ADR-0010).
   */
  send: (batch: TEntry[]) => unknown
  /** Flush when the buffer reaches this many events. */
  maxBatchSize?: number
  /** Flush on this interval, in milliseconds. */
  flushInterval?: number
  /** Convert a captured event into a batch entry. Defaults to `serializeInteractionEvent`. */
  serialize?: (event: InteractionEvent<object>) => TEntry
}

export interface BufferedTransport {
  /** Wire via `tracker.subscribe(transport.enqueue)`. Ignored after dispose(). */
  enqueue: (event: InteractionEvent<object>) => void
  /** Deliver the current buffer immediately. No-op while empty. */
  flush: () => void
  /** Final flush, then detach the interval timer and page-lifecycle listeners. */
  dispose: () => void
}

const DEFAULT_MAX_BATCH_SIZE = 20
const DEFAULT_FLUSH_INTERVAL = 10_000

/**
 * Batch events and own the flush policy: size threshold, interval, page
 * lifecycle (pagehide / document hidden), and manual flush (ADR-0010).
 */
export function createBufferedTransport<TEntry = SerializedInteractionEvent>(
  options: BufferedTransportOptions<TEntry>,
): BufferedTransport {
  const {
    send,
    maxBatchSize = DEFAULT_MAX_BATCH_SIZE,
    flushInterval = DEFAULT_FLUSH_INTERVAL,
    serialize = serializeInteractionEvent as (event: InteractionEvent<object>) => TEntry,
  } = options

  let buffer: TEntry[] = []
  let disposed = false

  const flush = () => {
    if (buffer.length === 0) return
    const batch = buffer
    buffer = []
    try {
      const outcome = send(batch)
      // At-most-once: outcomes are ignored, but an unhandled rejection
      // must not surface as app noise (ADR-0010).
      if (outcome instanceof Promise) outcome.catch(() => {})
    } catch {
      // At-most-once: a throwing send must not break the emitting listener.
    }
  }

  const onPageHide = () => flush()
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flush()
  }

  // Construction is SSR-safe: timers and listeners attach only in a browser.
  const browser = typeof window !== 'undefined'
  const timer = browser ? setInterval(flush, flushInterval) : undefined
  if (browser) {
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
  }

  return {
    enqueue(event) {
      if (disposed) return
      buffer.push(serialize(event))
      if (buffer.length >= maxBatchSize) flush()
    },
    flush,
    dispose() {
      if (disposed) return
      disposed = true
      flush()
      if (timer !== undefined) clearInterval(timer)
      if (browser) {
        window.removeEventListener('pagehide', onPageHide)
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
    },
  }
}
