import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, multiTouch, pointer } from '../src'

describe('multi-touch detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startMultiTouchTracker(options?: Parameters<typeof multiTouch>[0]): InteractionEvent[] {
    tracker = defineTracker({ interactions: [pointer(), multiTouch(options)] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderSurface(): HTMLDivElement {
    const surface = document.createElement('div')
    document.body.appendChild(surface)
    return surface
  }

  function touch(
    target: Element,
    type: 'pointerdown' | 'pointerup' | 'pointercancel',
    pointerId: number,
    pointerType = 'touch',
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId, pointerType, isPrimary: pointerId === 1 }),
    )
  }

  function multiTouchEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'multi-touch')
  }

  it('reports simultaneous touches as one multi-touch', () => {
    const captured = startMultiTouchTracker()
    const surface = renderSurface()

    touch(surface, 'pointerdown', 11)
    touch(surface, 'pointerdown', 12)

    const events = multiTouchEvents(captured)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'multi-touch', target: surface })
    expect(events[0]?.detail.touches).toBe(2)
    const evidence = JSON.parse(JSON.stringify(events[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual([
      'pointer-down',
      'pointer-down',
    ])
  })

  it('ignores a lone touch', () => {
    const captured = startMultiTouchTracker()

    touch(renderSurface(), 'pointerdown', 11)

    expect(multiTouchEvents(captured)).toHaveLength(0)
  })

  it('ignores concurrent pointers that are not touches', () => {
    const captured = startMultiTouchTracker()
    const surface = renderSurface()

    touch(surface, 'pointerdown', 1, 'mouse')
    touch(surface, 'pointerdown', 11)

    expect(multiTouchEvents(captured)).toHaveLength(0)
  })

  it('reports once per touch episode', () => {
    const captured = startMultiTouchTracker()
    const surface = renderSurface()

    touch(surface, 'pointerdown', 11)
    touch(surface, 'pointerdown', 12)
    touch(surface, 'pointerup', 12)
    touch(surface, 'pointerdown', 13)

    expect(multiTouchEvents(captured)).toHaveLength(1)
  })

  it('reports a fresh episode after all touches lift', () => {
    const captured = startMultiTouchTracker()
    const surface = renderSurface()

    touch(surface, 'pointerdown', 11)
    touch(surface, 'pointerdown', 12)
    touch(surface, 'pointerup', 11)
    touch(surface, 'pointerup', 12)
    touch(surface, 'pointerdown', 21)
    touch(surface, 'pointerdown', 22)

    expect(multiTouchEvents(captured)).toHaveLength(2)
  })

  it('honours a custom touch threshold', () => {
    const captured = startMultiTouchTracker({ touches: 3 })
    const surface = renderSurface()

    touch(surface, 'pointerdown', 11)
    touch(surface, 'pointerdown', 12)
    expect(multiTouchEvents(captured)).toHaveLength(0)

    touch(surface, 'pointerdown', 13)
    expect(multiTouchEvents(captured)).toHaveLength(1)
    expect(multiTouchEvents(captured)[0]?.detail.touches).toBe(3)
  })

  it('cannot be composed without the pointer fundamental', () => {
    expect(() => defineTracker({ interactions: [multiTouch()] })).toThrowError(
      'requires "pointer"',
    )
  })
})
