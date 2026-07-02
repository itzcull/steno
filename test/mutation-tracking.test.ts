import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, mutation } from '../src'

describe('mutation tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startMutationTracker(
    root: EventTarget,
    options?: Parameters<typeof mutation>[0],
  ): InteractionEvent[] {
    tracker = defineTracker({ interactions: [mutation(options)] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start({ root })
    return captured
  }

  function renderContainer(): HTMLDivElement {
    const container = document.createElement('div')
    document.body.appendChild(container)
    return container
  }

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it('reports the page responding with new nodes', async () => {
    const container = renderContainer()
    const captured = startMutationTracker(container)

    container.appendChild(document.createElement('span'))

    await vi.waitFor(() => expect(captured).toHaveLength(1))
    expect(captured[0]).toMatchObject({ type: 'dom-mutation', target: null })
    expect(captured[0]?.detail).toMatchObject({ nodesAdded: 1, nodesRemoved: 0 })
  })

  it('reports attribute changes without their values', async () => {
    const container = renderContainer()
    const child = container.appendChild(document.createElement('span'))
    const captured = startMutationTracker(container)

    child.setAttribute('aria-expanded', 'secret-value')

    await vi.waitFor(() => expect(captured).toHaveLength(1))
    expect(captured[0]?.detail).toMatchObject({ attributesChanged: 1 })
    expect(JSON.stringify(captured)).not.toContain('secret-value')
  })

  it('stays silent for changes outside the observed root', async () => {
    const container = renderContainer()
    const captured = startMutationTracker(container)

    document.body.appendChild(document.createElement('span'))

    await pause(30)
    expect(captured).toHaveLength(0)
  })

  it('aggregates a suppressed burst into one trailing report', async () => {
    const container = renderContainer()
    const captured = startMutationTracker(container, { sampleInterval: 40 })

    container.appendChild(document.createElement('span'))
    await vi.waitFor(() => expect(captured).toHaveLength(1))
    container.appendChild(document.createElement('span'))
    container.appendChild(document.createElement('span'))

    await vi.waitFor(() => expect(captured).toHaveLength(2))
    expect(captured[1]?.detail.nodesAdded).toBe(2)
  })
})
