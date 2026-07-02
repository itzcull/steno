import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  BufferedTransport,
  BufferedTransportOptions,
  InteractionEvent,
  SerializedInteractionEvent,
} from '../src'
import { click, createBufferedTransport, defineTracker } from '../src'

describe('buffered transport', () => {
  const transports: BufferedTransport[] = []

  afterEach(() => {
    for (const transport of transports.splice(0)) {
      transport.dispose()
    }
    document.body.innerHTML = ''
    Reflect.deleteProperty(document, 'visibilityState')
  })

  function makeEvent(type: string): InteractionEvent {
    return { type, target: null, timestamp: 1, detail: {}, context: {} }
  }

  function createTransport(
    options: Partial<BufferedTransportOptions> = {},
  ): { transport: BufferedTransport; batches: SerializedInteractionEvent[][] } {
    const batches: SerializedInteractionEvent[][] = []
    const transport = createBufferedTransport({
      send: (batch) => {
        batches.push(batch)
      },
      ...options,
    })
    transports.push(transport)
    return { transport, batches }
  }

  it('delivers a single batch once the buffer reaches maxBatchSize', () => {
    const { transport, batches } = createTransport({ maxBatchSize: 3 })

    transport.enqueue(makeEvent('a'))
    transport.enqueue(makeEvent('b'))
    expect(batches).toHaveLength(0)

    transport.enqueue(makeEvent('c'))

    expect(batches).toHaveLength(1)
    expect(batches[0]?.map((entry) => entry.type)).toEqual(['a', 'b', 'c'])
  })

  it('flushes buffered events on the interval', async () => {
    const { transport, batches } = createTransport({ flushInterval: 40 })

    transport.enqueue(makeEvent('a'))

    await vi.waitFor(() => expect(batches).toHaveLength(1))
    expect(batches[0]).toHaveLength(1)
  })

  it('flushes pending events on pagehide', () => {
    const { transport, batches } = createTransport()

    transport.enqueue(makeEvent('a'))
    window.dispatchEvent(new Event('pagehide'))

    expect(batches).toHaveLength(1)
  })

  it('flushes when the document becomes hidden', () => {
    const { transport, batches } = createTransport()
    transport.enqueue(makeEvent('a'))

    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))

    expect(batches).toHaveLength(1)
  })

  it('sends immediately on manual flush and skips send while empty', () => {
    const { transport, batches } = createTransport()

    transport.flush()
    expect(batches).toHaveLength(0)

    transport.enqueue(makeEvent('a'))
    transport.flush()
    expect(batches).toHaveLength(1)
  })

  it('delivers the remaining buffer on dispose and ignores later enqueues', () => {
    const { transport, batches } = createTransport()
    transport.enqueue(makeEvent('a'))

    transport.dispose()
    expect(batches).toHaveLength(1)

    transport.enqueue(makeEvent('b'))
    transport.flush()
    expect(batches).toHaveLength(1)
  })

  it('loses no events across consecutive batches', () => {
    const { transport, batches } = createTransport({ maxBatchSize: 2 })

    transport.enqueue(makeEvent('a'))
    transport.enqueue(makeEvent('b'))
    transport.enqueue(makeEvent('c'))
    transport.flush()

    expect(batches.flat().map((entry) => entry.type)).toEqual(['a', 'b', 'c'])
  })

  it('produces JSON-serializable batches from real captured events', () => {
    const { transport, batches } = createTransport({ maxBatchSize: 1 })
    const tracker = defineTracker({ interactions: [click()], context: { app: 'test' } })
    tracker.subscribe(transport.enqueue)
    tracker.start()

    const button = document.createElement('button')
    button.id = 'buy'
    button.className = 'primary large'
    document.body.appendChild(button)
    button.click()
    tracker.stop()

    const entry = JSON.parse(JSON.stringify(batches[0]))[0]
    expect(entry.type).toBe('click')
    expect(entry.target).toEqual({ tag: 'button', id: 'buy', classes: ['primary', 'large'] })
    expect(entry.context).toEqual({ app: 'test' })
  })

  it('shapes batch entries with a custom serialize override', () => {
    const batches: unknown[][] = []
    const transport = createBufferedTransport<{ kind: string }>({
      send: (batch) => {
        batches.push(batch)
      },
      maxBatchSize: 1,
      serialize: (event) => ({ kind: event.type }),
    })
    transports.push(transport)

    transport.enqueue(makeEvent('a'))

    expect(batches[0]).toEqual([{ kind: 'a' }])
  })
})
