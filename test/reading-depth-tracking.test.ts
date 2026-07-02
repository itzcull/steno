import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, readingDepth, scroll } from '../src'

describe('reading-depth detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startDepthTracker(options?: Parameters<typeof readingDepth>[0]): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [scroll({ sampleInterval: 0 }), readingDepth(options)],
    })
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

  function scrollTo(container: HTMLDivElement, y: number): void {
    container.scrollTop = y
    container.dispatchEvent(new Event('scroll'))
  }

  function depthEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'reading-depth')
  }

  it('reports each depth milestone as the reader passes it', () => {
    const captured = startDepthTracker()
    const container = renderScrollContainer()

    scrollTo(container, 400) // progress (400 + 100) / 1000 = 0.5

    const events = depthEvents(captured)
    expect(events.map((event) => event.detail.milestone)).toEqual([0.25, 0.5])
    expect(events[0]).toMatchObject({ type: 'reading-depth', target: container })
    expect(events[0]?.detail.progress).toBe(0.5)
  })

  it('does not report a reached depth twice', () => {
    const captured = startDepthTracker()
    const container = renderScrollContainer()

    scrollTo(container, 400)
    scrollTo(container, 0)
    scrollTo(container, 400)

    expect(depthEvents(captured)).toHaveLength(2)
  })

  it('reaching the end reports full depth', () => {
    const captured = startDepthTracker()
    const container = renderScrollContainer()

    scrollTo(container, 900) // progress 1

    expect(depthEvents(captured).map((event) => event.detail.milestone)).toEqual([
      0.25, 0.5, 0.75, 1,
    ])
  })

  it('honours custom milestones', () => {
    const captured = startDepthTracker({ milestones: [0.5] })
    const container = renderScrollContainer()

    scrollTo(container, 900)

    expect(depthEvents(captured).map((event) => event.detail.milestone)).toEqual([0.5])
  })

  it('cannot be composed without the scroll fundamental', () => {
    expect(() => defineTracker({ interactions: [readingDepth()] })).toThrowError(
      'requires "scroll"',
    )
  })
})
