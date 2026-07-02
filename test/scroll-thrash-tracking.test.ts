import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, scroll, scrollThrash } from '../src'

describe('scroll-thrash detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startThrashTracker(options?: Parameters<typeof scrollThrash>[0]): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [scroll({ sampleInterval: 0 }), scrollThrash(options)],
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

  function thrashEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'scroll-thrash')
  }

  it('reports thrashing when scroll direction keeps reversing', () => {
    const captured = startThrashTracker()
    const container = renderScrollContainer()

    for (const y of [100, 50, 120, 40, 130]) scrollTo(container, y)

    const events = thrashEvents(captured)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'scroll-thrash', target: container })
    expect(events[0]?.detail).toMatchObject({ reversals: 3 })
    const evidence = JSON.parse(JSON.stringify(events[0]?.detail.evidence))
    expect(evidence).toHaveLength(3)
  })

  it('steady scrolling is not thrash', () => {
    const captured = startThrashTracker()
    const container = renderScrollContainer()

    for (const y of [50, 100, 150, 200, 250]) scrollTo(container, y)

    expect(thrashEvents(captured)).toHaveLength(0)
  })

  it('sustained thrashing reports once', () => {
    const captured = startThrashTracker()
    const container = renderScrollContainer()

    for (const y of [100, 50, 120, 40, 130, 30, 140, 20]) scrollTo(container, y)

    expect(thrashEvents(captured)).toHaveLength(1)
  })

  it('honours a custom reversal threshold', () => {
    const captured = startThrashTracker({ reversals: 2 })
    const container = renderScrollContainer()

    for (const y of [100, 50, 120, 40]) scrollTo(container, y)

    expect(thrashEvents(captured)).toHaveLength(1)
  })

  it('cannot be composed without the scroll fundamental', () => {
    expect(() => defineTracker({ interactions: [scrollThrash()] })).toThrowError(
      'requires "scroll"',
    )
  })
})
