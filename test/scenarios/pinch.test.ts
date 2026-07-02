import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../../src'
import { defineTracker, multiTouch, pinch, pointer, spread } from '../../src'
import { renderScenario, scenarioElement } from './support'

describe('pinch and spread scenarios', () => {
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

  function touch(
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

  function pinches(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'pinch')
  }

  function spreads(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'spread')
  }

  it('reports a spread when the shopper pinch-zooms into a product photo', () => {
    const captured = startGestureTracker()
    const root = renderScenario(`
      <figure class="w-96 overflow-hidden rounded-xl border shadow">
        <img data-testid="product-photo" class="h-72 w-96 touch-none object-cover" alt="Leather boot" />
        <figcaption class="p-2 text-sm text-gray-500">Pinch to zoom</figcaption>
      </figure>
    `)
    const photo = scenarioElement(root, 'product-photo')

    touch(photo, 'pointerdown', 1, 150, 200)
    touch(photo, 'pointerdown', 2, 250, 200)
    touch(photo, 'pointermove', 1, 90, 200)
    touch(photo, 'pointermove', 2, 340, 200)
    touch(photo, 'pointerup', 1, 90, 200)

    const zoomIns = spreads(captured)
    expect(zoomIns).toHaveLength(1)
    expect(zoomIns[0]).toMatchObject({ type: 'spread', target: photo })
    expect(zoomIns[0]?.detail.scale).toBeCloseTo(2.5, 5)
    expect(pinches(captured)).toHaveLength(0)

    const evidence = JSON.parse(JSON.stringify(zoomIns[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual([
      'pointer-down',
      'pointer-down',
      'pointer-up',
    ])
    expect(evidence[0].target).toMatchObject({ tag: 'img' })
  })

  it('reports a pinch when the traveller zooms out of a map', () => {
    const captured = startGestureTracker()
    const root = renderScenario(`
      <div data-testid="map" class="h-72 w-96 touch-none overflow-hidden rounded-lg bg-green-50">
        <div class="grid h-full grid-cols-3 grid-rows-3">
          <span class="border border-green-200"></span>
          <span class="border border-green-200"></span>
          <span class="border border-green-200"></span>
        </div>
      </div>
    `)
    const map = scenarioElement(root, 'map')

    touch(map, 'pointerdown', 1, 80, 150)
    touch(map, 'pointerdown', 2, 320, 150)
    touch(map, 'pointermove', 1, 170, 150)
    touch(map, 'pointermove', 2, 230, 150)
    touch(map, 'pointerup', 2, 230, 150)

    const zoomOuts = pinches(captured)
    expect(zoomOuts).toHaveLength(1)
    expect(zoomOuts[0]).toMatchObject({ type: 'pinch', target: map })
    expect(zoomOuts[0]?.detail.scale).toBeCloseTo(0.25, 5)
    expect(spreads(captured)).toHaveLength(0)
  })

  it('still reports the spread when the browser hijacks the gesture for native zoom', () => {
    const captured = startGestureTracker()
    const root = renderScenario(`
      <main class="flex justify-center bg-black p-4">
        <img data-testid="hero" class="h-80 w-full max-w-lg object-contain" alt="Gallery hero" />
      </main>
    `)
    const hero = scenarioElement(root, 'hero')

    touch(hero, 'pointerdown', 1, 160, 120)
    touch(hero, 'pointerdown', 2, 240, 120)
    touch(hero, 'pointermove', 1, 110, 120)
    touch(hero, 'pointermove', 2, 300, 120)
    // The browser takes over for native page zoom, cancelling the pointer.
    touch(hero, 'pointercancel', 1, 110, 120)

    const zoomIns = spreads(captured)
    expect(zoomIns).toHaveLength(1)
    expect(zoomIns[0]?.detail.scale).toBeCloseTo(2.375, 5)

    const evidence = JSON.parse(JSON.stringify(zoomIns[0]?.detail.evidence))
    expect(evidence[evidence.length - 1].type).toBe('pointer-cancel')
  })

  it('a two-finger rest that barely drifts is neither a pinch nor a spread', () => {
    const captured = startGestureTracker()
    const root = renderScenario(`
      <article data-testid="reader" class="w-96 touch-pan-y rounded-lg border p-6 leading-relaxed">
        <h1 class="text-xl font-semibold">The quiet coastline</h1>
        <p class="mt-3 text-gray-700">A long read the visitor steadies with two fingers.</p>
      </article>
    `)
    const reader = scenarioElement(root, 'reader')

    touch(reader, 'pointerdown', 1, 150, 150)
    touch(reader, 'pointerdown', 2, 250, 150)
    touch(reader, 'pointermove', 1, 156, 150)
    touch(reader, 'pointermove', 2, 246, 150)
    touch(reader, 'pointerup', 1, 156, 150)

    expect(pinches(captured)).toHaveLength(0)
    expect(spreads(captured)).toHaveLength(0)
  })

  it('a gallery composing pinch, spread, and multi-touch fires each only for its own gesture', () => {
    const captured = startGestureTracker([
      pointer({ moves: true, moveInterval: 0 }),
      pinch(),
      spread(),
      multiTouch(),
    ])
    const root = renderScenario(`
      <section class="w-[28rem] rounded-xl border p-4 shadow">
        <div data-testid="stage" class="h-72 w-full touch-none rounded bg-gray-100"></div>
        <p class="mt-2 text-center text-sm text-gray-500">Pinch or spread to reframe</p>
      </section>
    `)
    const stage = scenarioElement(root, 'stage')

    // The visitor spreads two fingers to zoom in.
    touch(stage, 'pointerdown', 1, 180, 160)
    touch(stage, 'pointerdown', 2, 260, 160)
    touch(stage, 'pointermove', 1, 120, 160)
    touch(stage, 'pointermove', 2, 340, 160)
    touch(stage, 'pointerup', 1, 120, 160)
    touch(stage, 'pointerup', 2, 340, 160)

    // Then pinches two fresh fingers to zoom back out.
    touch(stage, 'pointerdown', 3, 90, 160)
    touch(stage, 'pointerdown', 4, 330, 160)
    touch(stage, 'pointermove', 3, 190, 160)
    touch(stage, 'pointermove', 4, 250, 160)
    touch(stage, 'pointerup', 3, 190, 160)
    touch(stage, 'pointerup', 4, 250, 160)

    expect(spreads(captured)).toHaveLength(1)
    expect(spreads(captured)[0]?.target).toBe(stage)
    expect(pinches(captured)).toHaveLength(1)
    expect(pinches(captured)[0]?.target).toBe(stage)
    expect(captured.filter((event) => event.type === 'multi-touch')).toHaveLength(2)
  })
})
