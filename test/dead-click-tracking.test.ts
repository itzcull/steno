import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { click, deadClick, defineTracker, mutation } from '../src'

describe('dead-click detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startDeadClickTracker(root: EventTarget): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [click(), mutation(), deadClick({ wait: 40 })],
    })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start({ root })
    return captured
  }

  function renderContainerWithButton(): { container: HTMLDivElement; button: HTMLButtonElement } {
    const container = document.createElement('div')
    const button = document.createElement('button')
    container.appendChild(button)
    document.body.appendChild(container)
    return { container, button }
  }

  function deadClicks(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'dead-click')
  }

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it('reports a click the page never responds to', async () => {
    const { container, button } = renderContainerWithButton()
    const captured = startDeadClickTracker(container)

    button.click()

    await vi.waitFor(() => expect(deadClicks(captured)).toHaveLength(1))
    expect(deadClicks(captured)[0]).toMatchObject({ type: 'dead-click', target: button })
    const evidence = JSON.parse(JSON.stringify(deadClicks(captured)[0]?.detail.evidence))
    expect(evidence[0]).toMatchObject({ type: 'click', target: { tag: 'button' } })
  })

  it('a click the page responds to is not dead', async () => {
    const { container, button } = renderContainerWithButton()
    const captured = startDeadClickTracker(container)

    button.click()
    container.appendChild(document.createElement('span'))

    await pause(80)
    expect(deadClicks(captured)).toHaveLength(0)
  })

  it('monitors only the latest click', async () => {
    const { container, button } = renderContainerWithButton()
    const other = container.appendChild(document.createElement('button'))
    const captured = startDeadClickTracker(container)

    button.click()
    other.click()

    await pause(80)
    const events = deadClicks(captured)
    expect(events).toHaveLength(1)
    expect(events[0]?.target).toBe(other)
  })

  it('cannot be composed without its feeds', () => {
    expect(() => defineTracker({ interactions: [click(), deadClick()] })).toThrowError(
      'requires "mutation"',
    )
  })
})
