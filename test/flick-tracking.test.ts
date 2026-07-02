import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, drag, flick, pointer } from '../src'

describe('flick detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startFlickTracker(options?: Parameters<typeof flick>[0]): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [pointer({ moves: true, moveInterval: 0 }), drag(), flick(options)],
    })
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
    type: 'pointerdown' | 'pointerup',
    x: number,
    y: number,
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: y }),
    )
  }

  function flickEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'flick')
  }

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it('derives a flick from a fast, short drag', () => {
    const captured = startFlickTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointerup', 200, 0)

    const flicks = flickEvents(captured)
    expect(flicks).toHaveLength(1)
    expect(flicks[0]).toMatchObject({ type: 'flick', target: surface })
    expect(flicks[0]?.detail).toMatchObject({ direction: 'right', dx: 200, dy: 0 })
    expect(flicks[0]?.detail.velocity).toBeGreaterThan(0)
    const evidence = JSON.parse(JSON.stringify(flicks[0]?.detail.evidence))
    expect(evidence[0]).toMatchObject({ type: 'drag' })
  })

  it('delivers the drag before the flick derived from it', () => {
    const captured = startFlickTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointerup', 200, 0)

    const types = captured.map((event) => event.type)
    expect(types.indexOf('drag')).toBeLessThan(types.indexOf('flick'))
  })

  it('reads direction from the dominant axis', () => {
    const captured = startFlickTracker()
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    point(surface, 'pointerup', 10, -150)

    expect(flickEvents(captured)[0]?.detail.direction).toBe('up')
  })

  it('a slow drag is not a flick', async () => {
    const captured = startFlickTracker({ minVelocity: 0, maxDuration: 40 })
    const surface = renderSurface()

    point(surface, 'pointerdown', 0, 0)
    await pause(60)
    point(surface, 'pointerup', 200, 0)

    expect(captured.some((event) => event.type === 'drag')).toBe(true)
    expect(flickEvents(captured)).toHaveLength(0)
  })

  it('cannot be composed without the drag derivation', () => {
    expect(() => defineTracker({ interactions: [pointer(), flick()] })).toThrowError(
      'requires "drag"',
    )
  })
})
