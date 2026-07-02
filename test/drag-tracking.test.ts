import { afterEach, describe, expect, it } from 'vitest'
import type { Interaction, InteractionEvent, Tracker } from '../src'
import { defineTracker, drag, pointer } from '../src'

describe('drag detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startDragTracker(
    interactions: Interaction[] = [pointer({ moves: true, moveInterval: 0 }), drag()],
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

  function point(
    target: Element,
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    x: number,
    y: number,
    pointerId = 1,
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId, clientX: x, clientY: y }),
    )
  }

  function dragEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'drag')
  }

  it('recognizes a press, move, release sequence as a drag', () => {
    const captured = startDragTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointermove', 50, 0)
    point(surface, 'pointerup', 100, 0)

    const drags = dragEvents(captured)
    expect(drags).toHaveLength(1)
    expect(drags[0]).toMatchObject({ type: 'drag', target: surface })
    expect(drags[0]?.detail).toMatchObject({ dx: 100, dy: 0, distance: 100, moves: 1 })
    expect(drags[0]?.detail.duration).toBeTypeOf('number')
    expect(drags[0]?.detail.velocity).toBeGreaterThan(0)
    const evidence = JSON.parse(JSON.stringify(drags[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual([
      'pointer-down',
      'pointer-up',
    ])
  })

  it('does not mistake a stationary press for a drag', () => {
    const captured = startDragTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 5, 5)
    point(surface, 'pointerup', 7, 5)

    expect(dragEvents(captured)).toHaveLength(0)
  })

  it('measures net displacement in both axes', () => {
    const captured = startDragTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 100, 100)
    point(surface, 'pointerup', 40, 130)

    const detail = dragEvents(captured)[0]?.detail
    expect(detail).toMatchObject({ dx: -60, dy: 30 })
    expect(detail?.distance).toBeCloseTo(67.08, 1)
  })

  it('still recognizes drags when movement capture is off', () => {
    const captured = startDragTracker([pointer(), drag()])
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointerup', 50, 0)

    const drags = dragEvents(captured)
    expect(drags).toHaveLength(1)
    expect(drags[0]?.detail).toMatchObject({ dx: 50, moves: 0 })
  })

  it('discards a gesture the platform cancels', () => {
    const captured = startDragTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointermove', 60, 0)
    point(surface, 'pointercancel', 60, 0)
    point(surface, 'pointerup', 100, 0)

    expect(dragEvents(captured)).toHaveLength(0)
  })

  it('tracks concurrent pointers independently', () => {
    const captured = startDragTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0, 1)
    point(surface, 'pointerdown', 10, 10, 2)
    point(surface, 'pointerup', 60, 0, 1)
    point(surface, 'pointerup', 10, 90, 2)

    const drags = dragEvents(captured)
    expect(drags).toHaveLength(2)
    expect(drags[0]?.detail).toMatchObject({ dx: 60, dy: 0 })
    expect(drags[1]?.detail).toMatchObject({ dx: 0, dy: 80 })
  })

  it('qualifies a return-to-origin scribble by its extent', () => {
    const captured = startDragTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointermove', 40, 0)
    point(surface, 'pointerup', 0, 0)

    const detail = dragEvents(captured)[0]?.detail
    expect(detail).toMatchObject({ distance: 0, extent: 40 })
  })

  it('honours a custom minimum distance', () => {
    const captured = startDragTracker([pointer({ moves: true, moveInterval: 0 }), drag({ minDistance: 200 })])
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointerup', 100, 0)

    expect(dragEvents(captured)).toHaveLength(0)
  })

  it('cannot be composed without the pointer fundamental', () => {
    expect(() => defineTracker({ interactions: [drag()] })).toThrowError('requires "pointer"')
  })
})
