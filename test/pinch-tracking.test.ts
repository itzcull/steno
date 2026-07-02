import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, pinch, pointer, spread } from '../src'

describe('pinch and spread detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startGestureTracker(
    interactions = [pointer({ moves: true, moveInterval: 0 }), pinch(), spread()],
  ): InteractionEvent[] {
    tracker = defineTracker({ interactions })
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

  function touchPoint(
    target: Element,
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    pointerId: number,
    x: number,
    y: number,
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId,
        pointerType: 'touch',
        clientX: x,
        clientY: y,
      }),
    )
  }

  function ofType(captured: InteractionEvent[], type: string): InteractionEvent[] {
    return captured.filter((event) => event.type === type)
  }

  it('reports two touches converging as a pinch', () => {
    const captured = startGestureTracker()
    const surface = renderSurface()

    touchPoint(surface, 'pointerdown', 1, 0, 0)
    touchPoint(surface, 'pointerdown', 2, 100, 0)
    touchPoint(surface, 'pointermove', 1, 30, 0)
    touchPoint(surface, 'pointermove', 2, 70, 0)
    touchPoint(surface, 'pointerup', 1, 30, 0)

    const pinches = ofType(captured, 'pinch')
    expect(pinches).toHaveLength(1)
    expect(pinches[0]).toMatchObject({ type: 'pinch', target: surface })
    expect(pinches[0]?.detail.scale).toBeCloseTo(0.4, 5)
    expect(ofType(captured, 'spread')).toHaveLength(0)
    const evidence = JSON.parse(JSON.stringify(pinches[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual([
      'pointer-down',
      'pointer-down',
      'pointer-up',
    ])
  })

  it('reports two touches diverging as a spread', () => {
    const captured = startGestureTracker()
    const surface = renderSurface()

    touchPoint(surface, 'pointerdown', 1, 40, 0)
    touchPoint(surface, 'pointerdown', 2, 60, 0)
    touchPoint(surface, 'pointermove', 1, 0, 0)
    touchPoint(surface, 'pointermove', 2, 100, 0)
    touchPoint(surface, 'pointerup', 2, 100, 0)

    const spreads = ofType(captured, 'spread')
    expect(spreads).toHaveLength(1)
    expect(spreads[0]?.detail.scale).toBeCloseTo(5, 5)
    expect(ofType(captured, 'pinch')).toHaveLength(0)
  })

  it('a steady two-finger touch is neither', () => {
    const captured = startGestureTracker()
    const surface = renderSurface()

    touchPoint(surface, 'pointerdown', 1, 0, 0)
    touchPoint(surface, 'pointerdown', 2, 100, 0)
    touchPoint(surface, 'pointerup', 1, 0, 0)
    touchPoint(surface, 'pointerup', 2, 100, 0)

    expect(ofType(captured, 'pinch')).toHaveLength(0)
    expect(ofType(captured, 'spread')).toHaveLength(0)
  })

  it('a browser-cancelled pinch still reports', () => {
    const captured = startGestureTracker()
    const surface = renderSurface()

    touchPoint(surface, 'pointerdown', 1, 0, 0)
    touchPoint(surface, 'pointerdown', 2, 100, 0)
    touchPoint(surface, 'pointermove', 1, 40, 0)
    touchPoint(surface, 'pointermove', 2, 60, 0)
    touchPoint(surface, 'pointercancel', 1, 40, 0)

    expect(ofType(captured, 'pinch')).toHaveLength(1)
  })

  it('measures from release positions when movement capture is off', () => {
    const captured = startGestureTracker([pointer(), pinch()])
    const surface = renderSurface()

    touchPoint(surface, 'pointerdown', 1, 0, 0)
    touchPoint(surface, 'pointerdown', 2, 100, 0)
    touchPoint(surface, 'pointerup', 1, 45, 0)

    const pinches = ofType(captured, 'pinch')
    expect(pinches).toHaveLength(1)
    expect(pinches[0]?.detail.scale).toBeCloseTo(0.55, 5)
  })

  it('honours a custom threshold', () => {
    const captured = startGestureTracker([
      pointer({ moves: true, moveInterval: 0 }),
      pinch({ threshold: 0.7 }),
    ])
    const surface = renderSurface()

    touchPoint(surface, 'pointerdown', 1, 0, 0)
    touchPoint(surface, 'pointerdown', 2, 100, 0)
    touchPoint(surface, 'pointerup', 1, 60, 0) // scale 0.4 — not extreme enough for 0.7

    expect(ofType(captured, 'pinch')).toHaveLength(0)
  })

  it('cannot be composed without the pointer fundamental', () => {
    expect(() => defineTracker({ interactions: [pinch()] })).toThrowError('requires "pointer"')
    expect(() => defineTracker({ interactions: [spread()] })).toThrowError('requires "pointer"')
  })
})
