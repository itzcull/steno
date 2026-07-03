import { afterEach, describe, expect, it } from 'vitest'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { click, defineTracker, readingDepth, scroll, scrollThrash } from '../../src'
import { renderScenario, scenarioElement } from './support'

describe('scroll-thrash scenarios', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function observeScenario(
    root: HTMLElement,
    interactions: Interaction[] = [scroll({ sampleInterval: 0 }), scrollThrash()],
  ): InteractionEvent[] {
    tracker = defineTracker({ interactions })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start({ root })
    return captured
  }

  function thrashEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'scroll-thrash')
  }

  // Deterministic stand-in for a user dragging the scrollbar: place the offset,
  // then announce it, exactly as the browser fires one scroll event per move.
  function scrollThrough(container: HTMLElement, offsets: number[]): void {
    for (const top of offsets) {
      container.scrollTop = top
      container.dispatchEvent(new Event('scroll'))
    }
  }

  it('flags a reader ping-ponging through the terms of service hunting for a clause', () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-lg p-4">
        <h2 class="mb-2 text-lg font-semibold">Terms of Service</h2>
        <div data-testid="terms" class="h-64 overflow-y-auto rounded border border-gray-200 p-4 text-sm text-gray-700">
          <div class="h-[1200px] space-y-4">
            <p>1. Introduction and acceptance of these terms.</p>
            <p>7. Cancellation, renewal and refund policy.</p>
            <p>14. Governing law and dispute resolution.</p>
          </div>
        </div>
      </section>
    `)
    const terms = scenarioElement<HTMLDivElement>(root, 'terms')
    const captured = observeScenario(root)

    // The cancellation clause is nowhere to be seen: down, back up, down, up, down.
    scrollThrough(terms, [350, 80, 500, 120, 560])

    const thrash = thrashEvents(captured)
    expect(thrash).toHaveLength(1)
    expect(thrash[0]).toMatchObject({ type: 'scroll-thrash', target: terms })
    expect(thrash[0]?.detail).toMatchObject({ reversals: 3 })

    // The episode survives transport with its reversal points as evidence.
    const evidence = JSON.parse(JSON.stringify(thrash[0]?.detail.evidence))
    expect(evidence).toHaveLength(3)
    expect(evidence[0]).toMatchObject({ type: 'scroll' })
  })

  it('flags a shopper scanning a pricing table for a plan they cannot find', () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-lg p-4">
        <h2 class="mb-2 text-lg font-semibold">Compare plans</h2>
        <div data-testid="pricing" class="h-64 overflow-y-auto rounded border border-gray-200">
          <table class="w-full text-left text-sm">
            <thead class="bg-gray-50">
              <tr><th class="p-3">Feature</th><th class="p-3">Free</th><th class="p-3">Pro</th></tr>
            </thead>
            <tbody>
              <tr class="border-t border-gray-100"><td class="p-3">Projects</td><td class="p-3">3</td><td class="p-3">Unlimited</td></tr>
              <tr class="border-t border-gray-100"><td class="p-3">Seats</td><td class="p-3">1</td><td class="p-3">25</td></tr>
              <tr class="border-t border-gray-100"><td class="p-3">SSO</td><td class="p-3">—</td><td class="p-3">Yes</td></tr>
            </tbody>
          </table>
          <div class="h-[1200px]"></div>
        </div>
      </section>
    `)
    const pricing = scenarioElement<HTMLDivElement>(root, 'pricing')
    const captured = observeScenario(root)

    // Up and down the comparison rows chasing a feature that isn't listed.
    scrollThrough(pricing, [300, 60, 340, 90, 380, 100])

    const thrash = thrashEvents(captured)
    expect(thrash).toHaveLength(1)
    expect(thrash[0]?.target).toBe(pricing)

    // Evidence pins the exact offsets where the direction flipped.
    const evidence = JSON.parse(JSON.stringify(thrash[0]?.detail.evidence))
    expect(evidence.map((entry: { detail: { y: number } }) => entry.detail.y)).toEqual([340, 90, 380])
  })

  it('does not flag a settled reader moving steadily down a long article', () => {
    const root = renderScenario(`
      <article class="mx-auto max-w-lg p-4">
        <h1 class="mb-2 text-xl font-semibold">The history of the typewriter</h1>
        <div data-testid="article" class="h-64 overflow-y-auto text-sm leading-6 text-gray-700">
          <div class="h-[1200px]">A long, absorbing account the reader works through top to bottom.</div>
        </div>
      </article>
    `)
    const article = scenarioElement<HTMLDivElement>(root, 'article')
    const captured = observeScenario(root)

    // One direction, ever downward — reading, not searching.
    scrollThrough(article, [120, 240, 360, 480, 600, 720])

    expect(captured.some((event) => event.type === 'scroll')).toBe(true)
    expect(thrashEvents(captured)).toHaveLength(0)
  })

  it('reports the thrashed feed without implicating a calmly scrolled chat sidebar', () => {
    const root = renderScenario(`
      <div class="mx-auto flex max-w-3xl gap-4 p-4">
        <main data-testid="feed" class="h-64 flex-1 overflow-y-auto rounded border border-gray-200 p-3">
          <div class="h-[1200px] space-y-3 text-sm text-gray-700">An endless social feed of posts.</div>
        </main>
        <aside data-testid="chat" class="h-64 w-64 overflow-y-auto rounded border border-gray-200 p-3">
          <div class="h-[1200px] space-y-2 text-sm text-gray-600">A running chat conversation.</div>
        </aside>
      </div>
    `)
    const feed = scenarioElement<HTMLElement>(root, 'feed')
    const chat = scenarioElement<HTMLElement>(root, 'chat')
    const captured = observeScenario(root)

    // The sidebar just follows the conversation downward…
    scrollThrough(chat, [60, 140, 220, 300])
    // …while the reader hunts a post in the feed and keeps overshooting it.
    scrollThrough(feed, [320, 90, 360, 110, 400])

    const thrash = thrashEvents(captured)
    expect(thrash).toHaveLength(1)
    expect(thrash[0]?.target).toBe(feed)

    // Both panels were live; the verdict is scoped to the one that thrashed.
    const scrolls = captured.filter((event) => event.type === 'scroll')
    expect(scrolls.some((event) => event.target === chat)).toBe(true)
    expect(scrolls.some((event) => event.target === feed)).toBe(true)
  })

  it('tracks reading depth, clicks and thrash independently in one help-doc composition', () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-lg p-4">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="text-lg font-semibold">Getting started</h2>
          <button data-testid="search" class="rounded border border-gray-300 px-2 py-1 text-sm">Search doc</button>
        </div>
        <div data-testid="doc" class="h-64 overflow-y-auto rounded border border-gray-200 p-4 text-sm text-gray-700">
          <div class="h-[1200px] space-y-4">Setup steps the reader follows, then loses their place in.</div>
        </div>
      </section>
    `)
    const doc = scenarioElement<HTMLDivElement>(root, 'doc')
    const search = scenarioElement<HTMLButtonElement>(root, 'search')
    const captured = observeScenario(root, [
      click(),
      scroll({ sampleInterval: 0 }),
      readingDepth(),
      scrollThrash(),
    ])

    // Reads well into the doc, gets lost and thrashes, then reaches for search.
    scrollThrough(doc, [340, 90, 420, 110, 900])
    search.click()

    // Each behaviour reports on its own terms, no cross-talk between them.
    const thrash = thrashEvents(captured)
    expect(thrash).toHaveLength(1)
    expect(thrash[0]?.target).toBe(doc)

    const depthMilestones = captured
      .filter((event) => event.type === 'reading-depth')
      .map((event) => event.detail.milestone)
    expect(depthMilestones).toContain(0.5)

    expect(captured.filter((event) => event.type === 'click')).toHaveLength(1)
  })
})
