import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, doubleClick } from '../src'

describe('double-click tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  it('reports where and how the user double-clicked', () => {
    tracker = defineTracker({ interactions: [doubleClick()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    const button = document.createElement('button')
    document.body.appendChild(button)

    button.dispatchEvent(
      new MouseEvent('dblclick', { bubbles: true, clientX: 12, clientY: 34, button: 0 }),
    )

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'double-click', target: button })
    expect(captured[0]?.detail).toEqual({ x: 12, y: 34, button: 0 })
  })
})
