import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { click, defineTracker } from '../src'

describe('click tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startClickTracker(): InteractionEvent[] {
    tracker = defineTracker({ interactions: [click()] })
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

  it('reports a click interaction when the user clicks within the observed root', () => {
    const captured = startClickTracker()
    const button = renderButton()

    button.click()

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'click', target: button })
    expect(captured[0]?.timestamp).toBeTypeOf('number')
  })

  it('describes where and how the click happened', () => {
    const captured = startClickTracker()
    const button = renderButton()

    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: 12, clientY: 34, button: 0 }),
    )

    expect(captured[0]?.detail).toEqual({ x: 12, y: 34, button: 0 })
  })

  it('captures clicks even when an application handler stops propagation', () => {
    const captured = startClickTracker()
    const button = renderButton()
    button.addEventListener('click', (event) => event.stopPropagation())

    button.click()

    expect(captured).toHaveLength(1)
  })

  it('captures nothing when the tracker is composed without the click interaction', () => {
    tracker = defineTracker({ interactions: [] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()

    renderButton().click()

    expect(captured).toHaveLength(0)
  })
})
