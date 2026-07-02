import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { contextMenu, defineTracker } from '../src'

describe('context-menu tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startContextMenuTracker(): InteractionEvent[] {
    tracker = defineTracker({ interactions: [contextMenu()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  it('reports where the user summoned the context menu', () => {
    const captured = startContextMenuTracker()
    const image = document.createElement('img')
    document.body.appendChild(image)

    image.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 60, button: 2 }),
    )

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'context-menu', target: image })
    expect(captured[0]?.detail).toEqual({ x: 50, y: 60, button: 2 })
  })

  it('captures the attempt even when the app suppresses the menu', () => {
    const captured = startContextMenuTracker()
    const image = document.createElement('img')
    image.addEventListener('contextmenu', (event) => event.preventDefault())
    document.body.appendChild(image)

    image.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))

    expect(captured).toHaveLength(1)
  })
})
