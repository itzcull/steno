import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../../src'
import { click, defineTracker, multiTouch, pointer } from '../../src'
import { renderScenario, scenarioElement } from './support'

describe('multi-touch scenarios', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startTracker(
    interactions = [pointer(), multiTouch()],
  ): InteractionEvent[] {
    tracker = defineTracker({ interactions })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function finger(
    target: Element,
    type: 'pointerdown' | 'pointerup',
    pointerId: number,
    x = 0,
    y = 0,
    pointerType = 'touch',
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId,
        pointerType,
        clientX: x,
        clientY: y,
        isPrimary: pointerId === 1,
      }),
    )
  }

  function multiTouches(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'multi-touch')
  }

  it('two fingers landing on a lightbox photo begin one zoom gesture', () => {
    const captured = startTracker()
    const root = renderScenario(`
      <div class="fixed inset-0 flex items-center justify-center bg-black/80">
        <figure class="rounded-lg bg-white p-2 shadow-xl">
          <img data-testid="photo" class="h-64 w-96 rounded object-cover" alt="Holiday beach" />
          <figcaption class="mt-2 text-center text-sm text-gray-500">Beach, 2026</figcaption>
        </figure>
      </div>
    `)
    const photo = scenarioElement(root, 'photo')

    finger(photo, 'pointerdown', 11, 120, 80)
    finger(photo, 'pointerdown', 12, 240, 160)

    const gestures = multiTouches(captured)
    expect(gestures).toHaveLength(1)
    expect(gestures[0]).toMatchObject({ target: photo })
    expect(gestures[0]?.detail.touches).toBe(2)
    const evidence = JSON.parse(JSON.stringify(gestures[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual([
      'pointer-down',
      'pointer-down',
    ])
    expect(evidence[0].target).toMatchObject({ tag: 'img' })
  })

  it('a two-finger map pan is one gesture even when fingers land on different tiles', () => {
    const captured = startTracker()
    const root = renderScenario(`
      <div data-testid="map" class="grid h-64 w-96 grid-cols-2 overflow-hidden rounded border">
        <div data-testid="tile-west" class="bg-green-100"></div>
        <div data-testid="tile-east" class="bg-green-200"></div>
      </div>
    `)
    const west = scenarioElement(root, 'tile-west')
    const east = scenarioElement(root, 'tile-east')

    finger(west, 'pointerdown', 21, 40, 100)
    finger(east, 'pointerdown', 22, 300, 100)
    expect(multiTouches(captured)).toHaveLength(1)
    expect(multiTouches(captured)[0]?.target).toBe(east)

    finger(west, 'pointerup', 21, 60, 100)
    finger(east, 'pointerup', 22, 320, 100)
    finger(west, 'pointerdown', 23, 40, 100)
    finger(east, 'pointerdown', 24, 300, 100)

    expect(multiTouches(captured)).toHaveLength(2)
  })

  it('a three-finger whiteboard undo needs all three fingers down', () => {
    const captured = startTracker([pointer(), multiTouch({ touches: 3 })])
    const root = renderScenario(`
      <section class="flex h-72 flex-col rounded-lg border shadow-sm">
        <header class="border-b p-2 text-sm font-medium">Team whiteboard</header>
        <div data-testid="canvas" class="flex-1 bg-gray-50"></div>
      </section>
    `)
    const canvas = scenarioElement(root, 'canvas')

    finger(canvas, 'pointerdown', 31, 50, 50)
    finger(canvas, 'pointerdown', 32, 150, 50)
    expect(multiTouches(captured)).toHaveLength(0)

    finger(canvas, 'pointerdown', 33, 250, 50)

    const gestures = multiTouches(captured)
    expect(gestures).toHaveLength(1)
    expect(gestures[0]?.detail.touches).toBe(3)
  })

  it('rapidly tapping through a story carousel is not multi-touch', () => {
    const captured = startTracker()
    const root = renderScenario(`
      <div data-testid="story" class="relative h-80 w-48 overflow-hidden rounded-xl bg-gray-900">
        <div class="absolute top-2 flex w-full gap-1 px-2">
          <div class="h-1 flex-1 rounded bg-white/80"></div>
          <div class="h-1 flex-1 rounded bg-white/30"></div>
          <div class="h-1 flex-1 rounded bg-white/30"></div>
        </div>
      </div>
    `)
    const story = scenarioElement(root, 'story')

    for (const pointerId of [41, 42, 43]) {
      finger(story, 'pointerdown', pointerId, 160, 150)
      finger(story, 'pointerup', pointerId, 160, 150)
    }

    expect(multiTouches(captured)).toHaveLength(0)
  })

  it('a product gallery composes clicks and pinches without cross-talk', () => {
    const captured = startTracker([click(), pointer(), multiTouch()])
    const root = renderScenario(`
      <div class="w-96 rounded-lg border p-4">
        <img data-testid="product-photo" class="h-56 w-full rounded object-cover" alt="Sneaker" />
        <div class="mt-3 flex justify-between">
          <button data-testid="previous" class="rounded border px-3 py-1 text-sm">Previous</button>
          <button data-testid="next" class="rounded bg-black px-3 py-1 text-sm text-white">Next</button>
        </div>
      </div>
    `)
    const photo = scenarioElement(root, 'product-photo')
    const next = scenarioElement<HTMLButtonElement>(root, 'next')

    next.click()
    expect(multiTouches(captured)).toHaveLength(0)

    finger(photo, 'pointerdown', 51, 100, 100)
    finger(photo, 'pointerdown', 52, 200, 100)
    finger(photo, 'pointerup', 51, 100, 100)
    finger(photo, 'pointerup', 52, 200, 100)

    expect(captured.filter((event) => event.type === 'click')).toHaveLength(1)
    expect(captured.filter((event) => event.type === 'click')[0]?.target).toBe(next)
    expect(multiTouches(captured)).toHaveLength(1)
    expect(multiTouches(captured)[0]?.target).toBe(photo)
  })
})
