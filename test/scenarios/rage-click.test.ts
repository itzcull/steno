import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { click, defineTracker, focus, rageClick, scroll } from '../../src'
import { pause, renderScenario, scenarioElement } from './support'

describe('rage click scenarios', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function observeWith(interactions: Interaction[]): InteractionEvent[] {
    tracker = defineTracker({ interactions })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function rageEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'rage-click')
  }

  it('catches a shopper hammering an unresponsive checkout button', async () => {
    const captured = observeWith([click(), rageClick()])
    const root = renderScenario(`
      <section class="mx-auto max-w-sm rounded-xl border border-gray-200 p-6 shadow-sm">
        <h2 class="text-lg font-semibold">Order summary</h2>
        <p class="mt-2 text-sm text-gray-500">Total due today: $49.00</p>
        <button data-testid="pay-now" class="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">
          <span>Pay now</span>
        </button>
      </section>
    `)
    const payNow = scenarioElement<HTMLButtonElement>(root, 'pay-now')

    // The payment handler silently failed to attach; the shopper hammers.
    await userEvent.click(payNow)
    await userEvent.click(payNow)
    await userEvent.click(payNow)

    const rage = rageEvents(captured)
    expect(rage).toHaveLength(1)
    expect(rage[0]?.detail.clicks).toBe(3)
    expect(rage[0]?.detail.duration).toBeTypeOf('number')
    expect(payNow.contains(rage[0]?.target as Node)).toBe(true)

    // The frustration record is transport-safe, evidence included.
    const wire = JSON.parse(JSON.stringify(rage[0]?.detail.evidence))
    expect(wire).toHaveLength(3)
    expect(wire[0]).toMatchObject({ type: 'click' })
  })

  it('spots the stuck save button in a busy settings panel without cross-talk', async () => {
    const captured = observeWith([click(), scroll(), focus(), rageClick()])
    const root = renderScenario(`
      <aside class="w-80 rounded-lg border border-gray-200">
        <div data-testid="options" class="h-40 overflow-y-scroll p-4">
          <div class="h-[600px] space-y-2 text-sm text-gray-600">Notification, privacy and billing options…</div>
        </div>
        <div class="border-t border-gray-200 p-4">
          <label class="block text-sm font-medium">Display name
            <input data-testid="display-name" class="mt-1 w-full rounded border border-gray-300 px-2 py-1" />
          </label>
          <button data-testid="save" class="mt-3 rounded bg-emerald-600 px-4 py-2 text-white">Save changes</button>
        </div>
      </aside>
    `)
    const options = scenarioElement(root, 'options')
    const displayName = scenarioElement<HTMLInputElement>(root, 'display-name')
    const save = scenarioElement<HTMLButtonElement>(root, 'save')

    // A normal editing session…
    options.scrollTop = 120
    options.dispatchEvent(new Event('scroll'))
    displayName.focus()
    // …until saving stops responding.
    await userEvent.click(save)
    await userEvent.click(save)
    await userEvent.click(save)

    const types = captured.map((event) => event.type)
    expect(types).toContain('scroll')
    expect(types).toContain('focus')
    const rage = rageEvents(captured)
    expect(rage).toHaveLength(1)
    expect(save.contains(rage[0]?.target as Node)).toBe(true)
  })

  it('reports one frustration episode however long the FAQ item is hammered', async () => {
    const captured = observeWith([click(), rageClick()])
    const root = renderScenario(`
      <ul class="divide-y divide-gray-200 rounded-lg border border-gray-200">
        <li>
          <button data-testid="faq-refunds" class="w-full px-4 py-3 text-left font-medium">
            How do refunds work?
          </button>
          <div class="hidden px-4 pb-3 text-sm text-gray-600">Refunds arrive in 5–10 days.</div>
        </li>
      </ul>
    `)
    const question = scenarioElement<HTMLButtonElement>(root, 'faq-refunds')

    // The expand handler is broken; the reader keeps clicking.
    for (let i = 0; i < 5; i += 1) await userEvent.click(question)

    expect(rageEvents(captured)).toHaveLength(1)
    expect(captured.filter((event) => event.type === 'click')).toHaveLength(5)
  })

  it('does not mistake quick gallery browsing for frustration', async () => {
    const captured = observeWith([click(), rageClick()])
    const root = renderScenario(`
      <div class="grid grid-cols-3 gap-2">
        <button data-testid="thumb-1" class="h-20 rounded bg-gray-200"></button>
        <button data-testid="thumb-2" class="h-20 rounded bg-gray-300"></button>
        <button data-testid="thumb-3" class="h-20 rounded bg-gray-400"></button>
      </div>
    `)

    // Flicking through photos is fast, deliberate clicking — on distinct targets.
    await userEvent.click(scenarioElement(root, 'thumb-1'))
    await userEvent.click(scenarioElement(root, 'thumb-2'))
    await userEvent.click(scenarioElement(root, 'thumb-3'))
    await userEvent.click(scenarioElement(root, 'thumb-1'))

    expect(rageEvents(captured)).toHaveLength(0)
    expect(captured.filter((event) => event.type === 'click')).toHaveLength(4)
  })

  it('does not mistake patient retries for frustration', async () => {
    const captured = observeWith([click(), rageClick({ clicks: 2, within: 40 })])
    const root = renderScenario(`
      <div class="rounded-lg border border-red-200 bg-red-50 p-4">
        <p class="text-sm text-red-700">Upload failed. Check your connection and try again.</p>
        <button data-testid="retry" class="mt-2 rounded border border-red-300 px-3 py-1 text-sm">Retry upload</button>
      </div>
    `)
    const retry = scenarioElement<HTMLButtonElement>(root, 'retry')

    // The user retries calmly, waiting between attempts.
    await userEvent.click(retry)
    await pause(60)
    await userEvent.click(retry)
    await pause(60)
    await userEvent.click(retry)

    expect(rageEvents(captured)).toHaveLength(0)
  })
})
