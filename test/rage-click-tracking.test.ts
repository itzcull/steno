import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { click, defineTracker, rageClick } from '../src'

describe('rage click detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startRageTracker(options?: Parameters<typeof rageClick>[0]): InteractionEvent[] {
    tracker = defineTracker({ interactions: [click(), rageClick(options)] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderButton(): HTMLButtonElement {
    const button = document.createElement('button')
    document.body.appendChild(button)
    return button
  }

  function rageEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'rage-click')
  }

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it('reports a rage click when the same element is hammered', () => {
    const captured = startRageTracker()
    const button = renderButton()

    button.click()
    button.click()
    button.click()

    const rage = rageEvents(captured)
    expect(rage).toHaveLength(1)
    expect(rage[0]).toMatchObject({ type: 'rage-click', target: button })
    expect(rage[0]?.detail).toMatchObject({ clicks: 3 })
    expect(rage[0]?.detail.duration).toBeTypeOf('number')
  })

  it('delivers the constituent clicks before the derived event', () => {
    const captured = startRageTracker()
    const button = renderButton()

    button.click()
    button.click()
    button.click()

    expect(captured.map((event) => event.type)).toEqual([
      'click',
      'click',
      'click',
      'rage-click',
    ])
  })

  it('carries its evidence as transport-safe snapshots of the clicks', () => {
    const captured = startRageTracker()
    const button = renderButton()
    button.id = 'buy'

    button.click()
    button.click()
    button.click()

    const detail = rageEvents(captured)[0]?.detail
    const evidence = JSON.parse(JSON.stringify(detail?.evidence))
    expect(evidence).toHaveLength(3)
    expect(evidence[0]).toMatchObject({ type: 'click', target: { tag: 'button', id: 'buy' } })
  })

  it('ignores clicks spread across different elements', () => {
    const captured = startRageTracker()
    const first = renderButton()
    const second = renderButton()

    first.click()
    first.click()
    second.click()

    expect(rageEvents(captured)).toHaveLength(0)
  })

  it('ignores clicks spread out over time', async () => {
    const captured = startRageTracker({ clicks: 2, within: 40 })
    const button = renderButton()

    button.click()
    await pause(60)
    button.click()

    expect(rageEvents(captured)).toHaveLength(0)
  })

  it('reports one rage click per sustained burst', () => {
    const captured = startRageTracker({ clicks: 2 })
    const button = renderButton()

    button.click()
    button.click()
    button.click()
    button.click()

    expect(rageEvents(captured)).toHaveLength(1)
  })

  it('reports again when a new burst starts after a pause', async () => {
    const captured = startRageTracker({ clicks: 2, within: 40 })
    const button = renderButton()

    button.click()
    button.click()
    await pause(60)
    button.click()
    button.click()

    expect(rageEvents(captured)).toHaveLength(2)
  })

  it('honours a custom click threshold', () => {
    const captured = startRageTracker({ clicks: 5 })
    const button = renderButton()

    for (let i = 0; i < 4; i += 1) button.click()
    expect(rageEvents(captured)).toHaveLength(0)

    button.click()
    expect(rageEvents(captured)).toHaveLength(1)
  })

  it('cannot be composed without the click fundamental', () => {
    expect(() => defineTracker({ interactions: [rageClick()] })).toThrowError(
      'requires "click"',
    )
  })
})
