import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../../src'
import { defineTracker, drag, flick, pointer } from '../../src'
import { pause, renderScenario, scenarioElement } from './support'

describe('flick scenarios', () => {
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

  function touchTrace(
    target: Element,
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    x: number,
    y: number,
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: 'touch',
        clientX: x,
        clientY: y,
      }),
    )
  }

  function flicks(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'flick')
  }

  it('reports a leftward flick when the shopper swipes the product carousel to the next photo', () => {
    const captured = startFlickTracker()
    const root = renderScenario(`
      <section class="w-80 overflow-hidden rounded-xl shadow">
        <div data-testid="carousel" class="flex h-48 w-80 touch-pan-y bg-gray-100">
          <img alt="front view" class="h-48 w-80 shrink-0 object-cover" />
          <img alt="side view" class="h-48 w-80 shrink-0 object-cover" />
        </div>
        <p class="p-2 text-sm text-gray-600">Photo 1 of 2</p>
      </section>
    `)
    const carousel = scenarioElement(root, 'carousel')

    touchTrace(carousel, 'pointerdown', 300, 120)
    touchTrace(carousel, 'pointermove', 180, 118)
    touchTrace(carousel, 'pointerup', 40, 116)

    const swipes = flicks(captured)
    expect(swipes).toHaveLength(1)
    expect(swipes[0]).toMatchObject({ type: 'flick', target: carousel })
    expect(swipes[0]?.detail).toMatchObject({ direction: 'left', dx: -260, dy: -4 })
  })

  it('delivers the drag first when the reader flicks a notification toast off the top', () => {
    const captured = startFlickTracker()
    const root = renderScenario(`
      <div id="undo-toast" data-testid="toast"
        class="fixed bottom-6 left-1/2 flex w-72 -translate-x-1/2 items-center justify-between rounded-lg bg-gray-900 px-4 py-3 text-white shadow-lg">
        <span>Message archived</span>
        <button class="font-semibold text-blue-300">Undo</button>
      </div>
    `)
    const toast = scenarioElement(root, 'toast')

    touchTrace(toast, 'pointerdown', 200, 520)
    touchTrace(toast, 'pointermove', 205, 430)
    touchTrace(toast, 'pointerup', 208, 380)

    const dismissals = flicks(captured)
    expect(dismissals).toHaveLength(1)
    expect(dismissals[0]?.detail.direction).toBe('up')

    const types = captured.map((event) => event.type)
    expect(types.indexOf('drag')).toBeLessThan(types.indexOf('flick'))

    const evidence = JSON.parse(JSON.stringify(dismissals[0]?.detail.evidence))
    expect(evidence).toHaveLength(1)
    expect(evidence[0]).toMatchObject({ type: 'drag', target: { tag: 'div', id: 'undo-toast' } })
  })

  it('closes the filter sheet when the shopper flicks its handle downward', () => {
    const captured = startFlickTracker()
    const root = renderScenario(`
      <div class="fixed inset-x-0 bottom-0 rounded-t-2xl bg-white shadow-2xl">
        <div data-testid="sheet-handle" class="flex justify-center py-3">
          <span class="h-1.5 w-10 rounded-full bg-gray-300"></span>
        </div>
        <div class="px-4 pb-6">
          <h2 class="text-lg font-semibold">Filters</h2>
          <label class="mt-2 block text-sm">Price range</label>
        </div>
      </div>
    `)
    const handle = scenarioElement(root, 'sheet-handle')

    touchTrace(handle, 'pointerdown', 190, 400)
    touchTrace(handle, 'pointermove', 192, 480)
    touchTrace(handle, 'pointerup', 195, 590)

    const dismissals = flicks(captured)
    expect(dismissals).toHaveLength(1)
    expect(dismissals[0]?.detail.direction).toBe('down')
    expect(dismissals[0]?.target).toBe(handle)
  })

  it('a careful price-slider adjustment is a drag but never a flick', async () => {
    const captured = startFlickTracker({ minVelocity: 0, maxDuration: 40 })
    const root = renderScenario(`
      <div class="w-72 p-4">
        <label class="text-sm font-medium">Max price</label>
        <div class="relative mt-2 h-2 rounded-full bg-gray-200">
          <div data-testid="slider-thumb"
            class="absolute -top-1.5 left-10 size-5 rounded-full border border-gray-300 bg-white shadow"></div>
        </div>
      </div>
    `)
    const thumb = scenarioElement(root, 'slider-thumb')

    touchTrace(thumb, 'pointerdown', 60, 96)
    touchTrace(thumb, 'pointermove', 110, 96)
    await pause(60)
    touchTrace(thumb, 'pointerup', 150, 96)

    expect(captured.some((event) => event.type === 'drag')).toBe(true)
    expect(flicks(captured)).toHaveLength(0)
  })

  it('an accidental nudge on a product card is neither a drag nor a flick', () => {
    const captured = startFlickTracker()
    const root = renderScenario(`
      <article data-testid="card" class="w-64 rounded-xl border border-gray-200 p-4 shadow-sm">
        <div class="h-32 rounded-lg bg-gray-100"></div>
        <h3 class="mt-3 font-semibold">Trail runners</h3>
        <p class="text-sm text-gray-600">$129</p>
      </article>
    `)
    const card = scenarioElement(root, 'card')

    touchTrace(card, 'pointerdown', 120, 200)
    touchTrace(card, 'pointerup', 123, 202)

    expect(captured.some((event) => event.type === 'drag')).toBe(false)
    expect(flicks(captured)).toHaveLength(0)
  })
})
