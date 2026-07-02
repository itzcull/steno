import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { click, defineTracker, drag, pointer } from '../../src'
import { renderScenario, scenarioElement } from './support'

describe('drag scenarios', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startTracker(interactions: Interaction[]): InteractionEvent[] {
    tracker = defineTracker({ interactions })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function point(
    target: Element,
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    x: number,
    y: number,
    pointerType = 'mouse',
  ): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType,
        clientX: x,
        clientY: y,
      }),
    )
  }

  function drags(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'drag')
  }

  it('captures a kanban card being dragged from To do toward Done', () => {
    const captured = startTracker([pointer({ moves: true, moveInterval: 0 }), drag()])
    const root = renderScenario(`
      <div class="flex gap-6 bg-slate-100 p-6">
        <section class="w-56 rounded-lg bg-white p-3 shadow">
          <h2 class="text-sm font-semibold text-slate-500">To do</h2>
          <article data-testid="card" class="mt-2 cursor-grab rounded border border-slate-200 p-3 text-sm">
            Ship onboarding email
          </article>
        </section>
        <section class="w-56 rounded-lg bg-white p-3 shadow">
          <h2 class="text-sm font-semibold text-slate-500">Done</h2>
        </section>
      </div>
    `)
    const card = scenarioElement(root, 'card')

    point(card, 'pointerdown', 120, 160)
    point(card, 'pointermove', 220, 158)
    point(card, 'pointermove', 320, 162)
    point(card, 'pointerup', 380, 164)

    const events = drags(captured)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'drag', target: card })
    expect(events[0]?.detail).toMatchObject({ dx: 260, dy: 4, moves: 2 })
    expect(events[0]?.detail.distance).toBeGreaterThan(250)
  })

  it('recognizes a notification swiped away even without movement capture', () => {
    const captured = startTracker([pointer(), drag()])
    const root = renderScenario(`
      <div class="fixed top-4 right-4 w-80">
        <div data-testid="toast" class="flex items-center justify-between rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
          <span>Report exported</span>
          <button class="text-slate-400">Dismiss</button>
        </div>
      </div>
    `)
    const toast = scenarioElement(root, 'toast')

    point(toast, 'pointerdown', 340, 40, 'touch')
    point(toast, 'pointerup', 96, 44, 'touch')

    const events = drags(captured)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ target: toast })
    expect(events[0]?.detail).toMatchObject({ dx: -244, moves: 0 })
  })

  it('qualifies a signature scribble that returns to its origin by extent', () => {
    const captured = startTracker([pointer({ moves: true, moveInterval: 0 }), drag()])
    const root = renderScenario(`
      <figure class="p-6">
        <div data-testid="signature-pad" class="h-40 w-96 rounded border-2 border-dashed border-slate-300 bg-white"></div>
        <figcaption class="mt-2 text-xs text-slate-400">Sign above</figcaption>
      </figure>
    `)
    const pad = scenarioElement(root, 'signature-pad')

    point(pad, 'pointerdown', 60, 300)
    point(pad, 'pointermove', 140, 330)
    point(pad, 'pointermove', 90, 360)
    point(pad, 'pointerup', 60, 300)

    const events = drags(captured)
    expect(events).toHaveLength(1)
    expect(events[0]?.detail.distance).toBe(0)
    expect(events[0]?.detail.extent).toBeGreaterThan(50)
  })

  it('does not mistake a feed scroll the platform takes over for a drag', () => {
    const captured = startTracker([pointer({ moves: true, moveInterval: 0 }), drag()])
    const root = renderScenario(`
      <ul data-testid="feed" class="h-64 space-y-2 overflow-y-auto p-4">
        ${'<li class="rounded bg-slate-100 p-3 text-sm">Someone posted an update</li>'.repeat(8)}
      </ul>
    `)
    const feed = scenarioElement(root, 'feed')

    point(feed, 'pointerdown', 180, 400, 'touch')
    point(feed, 'pointermove', 182, 320, 'touch')
    point(feed, 'pointercancel', 182, 320, 'touch')

    expect(drags(captured)).toHaveLength(0)
  })

  it('ordinary clicking around a card never registers as dragging', async () => {
    const captured = startTracker([click(), pointer({ moves: true, moveInterval: 0 }), drag()])
    const root = renderScenario(`
      <article class="w-64 rounded-lg border border-slate-200 p-4">
        <h3 class="text-sm font-medium">Ship onboarding email</h3>
        <button data-testid="archive" class="mt-3 rounded bg-slate-800 px-3 py-1 text-xs text-white">Archive</button>
      </article>
    `)

    await userEvent.click(scenarioElement(root, 'archive'))

    expect(captured.some((event) => event.type === 'click')).toBe(true)
    expect(drags(captured)).toHaveLength(0)
  })
})
