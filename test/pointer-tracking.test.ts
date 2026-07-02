import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, pointer } from '../src'

describe('pointer tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startPointerTracker(options?: Parameters<typeof pointer>[0]): InteractionEvent[] {
    tracker = defineTracker({ interactions: [pointer(options)] })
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

  function press(
    target: Element,
    type: 'pointerdown' | 'pointerup' | 'pointermove' | 'pointercancel',
    init: PointerEventInit = {},
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        ...init,
      }),
    )
  }

  it('reports where and how a pointer went down', () => {
    const captured = startPointerTracker()
    const surface = renderSurface()

    press(surface, 'pointerdown', { clientX: 10, clientY: 20, pointerType: 'touch', button: 0 })

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'pointer-down', target: surface })
    expect(captured[0]?.detail).toEqual({
      x: 10,
      y: 20,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
    })
  })

  it('reports the pointer lifting', () => {
    const captured = startPointerTracker()
    const surface = renderSurface()

    press(surface, 'pointerdown', { clientX: 10, clientY: 20 })
    press(surface, 'pointerup', { clientX: 40, clientY: 60 })

    expect(captured.map((event) => event.type)).toEqual(['pointer-down', 'pointer-up'])
    expect(captured[1]?.detail).toMatchObject({ x: 40, y: 60 })
  })

  it('reports the platform cancelling a gesture', () => {
    const captured = startPointerTracker()
    const surface = renderSurface()

    press(surface, 'pointerdown')
    press(surface, 'pointercancel')

    expect(captured.map((event) => event.type)).toEqual(['pointer-down', 'pointer-cancel'])
  })

  it('distinguishes simultaneous touches by pointer identity', () => {
    const captured = startPointerTracker()
    const surface = renderSurface()

    press(surface, 'pointerdown', { pointerId: 11, pointerType: 'touch', isPrimary: true })
    press(surface, 'pointerdown', { pointerId: 12, pointerType: 'touch', isPrimary: false })

    expect(captured.map((event) => event.detail.pointerId)).toEqual([11, 12])
    expect(captured.map((event) => event.detail.isPrimary)).toEqual([true, false])
  })

  it('ignores pointer movement unless asked to capture it', () => {
    const captured = startPointerTracker()
    const surface = renderSurface()

    press(surface, 'pointermove', { clientX: 5, clientY: 5 })

    expect(captured).toHaveLength(0)
  })

  it('samples a burst of movement down to one report', () => {
    const captured = startPointerTracker({ moves: true })
    const surface = renderSurface()

    press(surface, 'pointermove', { clientX: 1, clientY: 1 })
    press(surface, 'pointermove', { clientX: 2, clientY: 2 })
    press(surface, 'pointermove', { clientX: 3, clientY: 3 })

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'pointer-move', target: surface })
    expect(captured[0]?.detail).toMatchObject({ x: 1, y: 1 })
  })

  it('captures every movement when sampling is disabled', () => {
    const captured = startPointerTracker({ moves: true, moveInterval: 0 })
    const surface = renderSurface()

    press(surface, 'pointermove', { clientX: 1, clientY: 1 })
    press(surface, 'pointermove', { clientX: 2, clientY: 2 })

    expect(captured.map((event) => event.detail.x)).toEqual([1, 2])
  })

  it('samples each pointer independently during multi-touch movement', () => {
    const captured = startPointerTracker({ moves: true })
    const surface = renderSurface()

    press(surface, 'pointermove', { pointerId: 11, pointerType: 'touch', clientX: 1, clientY: 1 })
    press(surface, 'pointermove', { pointerId: 12, pointerType: 'touch', clientX: 9, clientY: 9 })

    expect(captured.map((event) => event.detail.pointerId)).toEqual([11, 12])
  })
})
