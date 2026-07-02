import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, scroll } from '../src'

describe('scroll tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
    document.body.style.height = ''
    window.scrollTo(0, 0)
  })

  function startScrollTracker(options?: Parameters<typeof scroll>[0]): InteractionEvent[] {
    tracker = defineTracker({ interactions: [scroll(options)] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderScrollContainer(): HTMLDivElement {
    const container = document.createElement('div')
    container.style.cssText = 'overflow-y: scroll; height: 100px'
    const content = document.createElement('div')
    content.style.height = '1000px'
    container.appendChild(content)
    document.body.appendChild(container)
    return container
  }

  it('reports how far a container has been scrolled', async () => {
    const captured = startScrollTracker()
    const container = renderScrollContainer()

    container.scrollTop = 300

    await vi.waitFor(() => expect(captured).toHaveLength(1))
    expect(captured[0]).toMatchObject({ type: 'scroll', target: container })
    expect(captured[0]?.detail).toEqual({ x: 0, y: 300, progress: 0.4 })
  })

  it('reports page scrolling against the document scrolling element', async () => {
    const captured = startScrollTracker()
    document.body.style.height = '3000px'

    window.scrollTo(0, 400)

    await vi.waitFor(() => expect(captured).toHaveLength(1))
    expect(captured[0]?.target).toBe(document.scrollingElement)
    expect(captured[0]?.detail).toMatchObject({ y: 400 })
    expect(captured[0]?.detail.progress).toBeGreaterThan(0)
    expect(captured[0]?.detail.progress).toBeLessThanOrEqual(1)
  })

  it('samples a burst of scrolling to a first and a final report', async () => {
    const captured = startScrollTracker({ sampleInterval: 40 })
    const container = renderScrollContainer()

    container.scrollTop = 100
    container.dispatchEvent(new Event('scroll'))
    container.scrollTop = 200
    container.dispatchEvent(new Event('scroll'))
    container.scrollTop = 350
    container.dispatchEvent(new Event('scroll'))

    expect(captured).toHaveLength(1)
    expect(captured[0]?.detail).toMatchObject({ y: 100 })

    await vi.waitFor(() => expect(captured).toHaveLength(2))
    expect(captured[1]?.detail).toMatchObject({ y: 350 })
  })

  it('stops reporting after the tracker stops mid-burst', async () => {
    const captured = startScrollTracker({ sampleInterval: 40 })
    const container = renderScrollContainer()

    container.dispatchEvent(new Event('scroll'))
    container.scrollTop = 200
    container.dispatchEvent(new Event('scroll'))
    tracker?.stop()

    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(captured).toHaveLength(1)
  })
})
