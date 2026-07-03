import { afterEach, describe, expect, it } from 'vitest'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { defineTracker, readingDepth, scroll } from '../../src'
import { renderScenario, scenarioElement } from './support'

describe('reading-depth scenarios', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function observeScenario(
    root: HTMLElement,
    interactions: Interaction[] = [scroll({ sampleInterval: 0 }), readingDepth()],
  ): InteractionEvent[] {
    tracker = defineTracker({ interactions })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start({ root })
    return captured
  }

  // Drive the scroll fundamental deterministically: place the viewport, then
  // fire the synchronous scroll event `scroll({ sampleInterval: 0 })` reports
  // without sampling. Progress is read at report time from the element.
  function readTo(container: HTMLElement, scrollTop: number): void {
    container.scrollTop = scrollTop
    container.dispatchEvent(new Event('scroll'))
  }

  function milestonesReached(captured: InteractionEvent[]) {
    return captured
      .filter((event) => event.type === 'reading-depth')
      .map((event) => event.detail.milestone)
  }

  it('records a blog reader passing every milestone from hero to comments', () => {
    // Scroll container is 400px tall over a 2000px article, so
    // progress = (scrollTop + 400) / 2000. Clean thresholds:
    //   0.25 at scrollTop 100, 0.50 at 600, 0.75 at 1100, 1.00 at 1600 (max).
    const root = renderScenario(`
      <article class="mx-auto max-w-2xl rounded-xl border border-gray-200 shadow-sm">
        <div data-testid="article" class="h-[400px] overflow-y-auto">
          <div class="h-[2000px] overflow-hidden">
            <header class="space-y-2 p-6">
              <p class="text-xs uppercase tracking-wide text-gray-400">Engineering</p>
              <h1 class="text-2xl font-bold">How we cut our build in half</h1>
            </header>
            <div class="space-y-4 px-6 text-sm leading-relaxed text-gray-700">
              <p>It started with a flaky cache…</p>
              <p>…and ended with a much smaller graph.</p>
            </div>
            <section class="mt-8 border-t border-gray-100 px-6 py-4">
              <h2 class="font-semibold">Comments</h2>
              <p class="text-sm text-gray-500">Great write-up, thanks!</p>
            </section>
          </div>
        </div>
      </article>
    `)
    const article = scenarioElement<HTMLDivElement>(root, 'article')
    const captured = observeScenario(root)

    readTo(article, 200) // progress 0.30 — crosses the fold (0.25)
    readTo(article, 700) // progress 0.55 — halfway (0.50)
    readTo(article, 1200) // progress 0.80 — into the comments (0.75)
    readTo(article, 1600) // progress 1.00 — the end

    expect(milestonesReached(captured)).toEqual([0.25, 0.5, 0.75, 1])

    // The final milestone is attributed to the article and carries a
    // transport-safe snapshot of the scroll that triggered it.
    const completion = captured.filter((event) => event.type === 'reading-depth').at(-1)
    expect(completion).toMatchObject({ target: article, detail: { milestone: 1, progress: 1 } })
    const evidence = JSON.parse(JSON.stringify(completion?.detail.evidence))
    expect(evidence[0]).toMatchObject({ type: 'scroll', detail: { progress: 1 } })
  })

  it('reports every milestone at once when a skimmer jumps to the footer', () => {
    // 300px viewport over a 1500px doc: progress = (scrollTop + 300) / 1500.
    // Jumping to the bottom (max scrollTop 1200) lands at progress 1.00, so a
    // single scroll crosses all four thresholds in one report burst.
    const root = renderScenario(`
      <main class="mx-auto max-w-3xl">
        <div data-testid="docs" class="h-[300px] overflow-y-auto rounded-lg bg-white">
          <div class="h-[1500px] overflow-hidden">
            <h1 class="p-6 text-xl font-bold">Installation guide</h1>
            <p class="px-6 text-sm text-gray-600">Step-by-step setup instructions…</p>
            <footer data-testid="footer" class="px-6 text-xs text-gray-400">Was this page helpful?</footer>
          </div>
        </div>
      </main>
    `)
    const docs = scenarioElement<HTMLDivElement>(root, 'docs')
    const captured = observeScenario(root)

    readTo(docs, docs.scrollHeight) // clamped to max scrollTop 1200 — progress 1.00

    expect(milestonesReached(captured)).toEqual([0.25, 0.5, 0.75, 1])
  })

  it('records only the first milestone for a visitor who bounces below the fold', () => {
    // 500px viewport over a 2500px landing page: progress = (scrollTop + 500) / 2500.
    // 0.25 arrives at scrollTop 125; 0.50 needs 750. A peek to 200 (progress
    // 0.28) crosses the fold and nothing more.
    const root = renderScenario(`
      <section class="mx-auto max-w-4xl">
        <div data-testid="landing" class="h-[500px] overflow-y-auto">
          <div class="h-[2500px] overflow-hidden bg-gradient-to-b from-white to-gray-50">
            <div class="p-10 text-center">
              <h1 class="text-3xl font-bold">Ship faster with Steno</h1>
              <button class="mt-4 rounded-lg bg-indigo-600 px-5 py-2 text-white">Start free</button>
            </div>
            <div class="px-10 text-sm text-gray-600">Trusted by teams everywhere…</div>
          </div>
        </div>
      </section>
    `)
    const landing = scenarioElement<HTMLDivElement>(root, 'landing')
    const captured = observeScenario(root)

    readTo(landing, 200) // progress 0.28 — just past the fold, then gone

    expect(milestonesReached(captured)).toEqual([0.25])
  })

  it('does not re-report depths when a re-reader scrolls back up and down again', () => {
    // 400px viewport over a 2000px essay: progress = (scrollTop + 400) / 2000.
    // 0.25 at 100, 0.50 at 600, 0.75 at 1100, 1.00 at 1600.
    const root = renderScenario(`
      <article class="mx-auto max-w-2xl">
        <div data-testid="essay" class="h-[400px] overflow-y-auto">
          <div class="h-[2000px] overflow-hidden p-6 text-sm leading-relaxed text-gray-700">
            <h1 class="text-xl font-bold">On paying attention</h1>
            <p>A long read worth returning to…</p>
          </div>
        </div>
      </article>
    `)
    const essay = scenarioElement<HTMLDivElement>(root, 'essay')
    const captured = observeScenario(root)

    readTo(essay, 700) // progress 0.55 — reaches 0.25 and 0.50
    readTo(essay, 0) // progress 0.20 — back to the intro, nothing new
    readTo(essay, 700) // progress 0.55 — re-reading the same stretch, no repeats

    expect(milestonesReached(captured)).toEqual([0.25, 0.5])

    readTo(essay, 1600) // progress 1.00 — finishing resumes from where depth left off

    expect(milestonesReached(captured)).toEqual([0.25, 0.5, 0.75, 1])
  })

  it('reports only the milestones an editorial team asked to watch', () => {
    // Editorial cares about halfway and completion only. 400px viewport over a
    // 2000px story: progress = (scrollTop + 400) / 2000, so 0.50 at scrollTop
    // 600 and 1.00 at 1600 — the default 0.25 and 0.75 must never appear.
    const root = renderScenario(`
      <article class="mx-auto max-w-2xl">
        <div data-testid="story" class="h-[400px] overflow-y-auto">
          <div class="h-[2000px] overflow-hidden p-6 text-sm leading-relaxed text-gray-700">
            <h1 class="text-xl font-bold">The feature that almost shipped</h1>
            <p>A newsroom retrospective…</p>
          </div>
        </div>
      </article>
    `)
    const story = scenarioElement<HTMLDivElement>(root, 'story')
    const captured = observeScenario(root, [
      scroll({ sampleInterval: 0 }),
      readingDepth({ milestones: [0.5, 1] }),
    ])

    readTo(story, 700) // progress 0.55 — halfway
    readTo(story, 1600) // progress 1.00 — completed

    expect(milestonesReached(captured)).toEqual([0.5, 1])
  })
})
