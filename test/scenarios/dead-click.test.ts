import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { click, deadClick, defineTracker, mutation, rageClick, scroll } from '../../src'
import { pause, renderScenario, scenarioElement } from './support'

describe('dead-click scenarios', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function observeScenario(
    root: HTMLElement,
    interactions: Interaction[] = [click(), mutation(), deadClick({ wait: 40 })],
  ): InteractionEvent[] {
    tracker = defineTracker({ interactions })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start({ root })
    return captured
  }

  function deadClicks(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'dead-click')
  }

  it('flags the "Load more" button whose request silently fails', async () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-md space-y-3 p-4">
        <ul class="space-y-2">
          <li class="rounded border border-gray-200 p-3">Post one</li>
          <li class="rounded border border-gray-200 p-3">Post two</li>
        </ul>
        <button data-testid="load-more" id="load-more" class="w-full rounded bg-blue-600 py-2 text-white">
          Load more
        </button>
      </section>
    `)
    const loadMore = scenarioElement<HTMLButtonElement>(root, 'load-more')
    // The handler's fetch rejects and the error is swallowed: nothing renders.
    loadMore.addEventListener('click', () => {})
    const captured = observeScenario(root)

    loadMore.click()

    await vi.waitFor(() => expect(deadClicks(captured)).toHaveLength(1))
    const dead = deadClicks(captured)[0]
    expect(dead).toMatchObject({ target: loadMore })
    expect(dead?.detail.waited).toBe(40)
    const evidence = JSON.parse(JSON.stringify(dead?.detail.evidence))
    expect(evidence[0]).toMatchObject({ type: 'click', target: { tag: 'button', id: 'load-more' } })
  })

  it('does not flag an FAQ accordion that expands on click', async () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-md divide-y divide-gray-200 p-4">
        <div class="py-3">
          <button data-testid="question" class="w-full text-left font-medium">
            Do you offer refunds?
          </button>
          <p data-testid="answer" class="hidden pt-2 text-sm text-gray-600">
            Yes — within 30 days, no questions asked.
          </p>
        </div>
      </section>
    `)
    const question = scenarioElement<HTMLButtonElement>(root, 'question')
    const answer = scenarioElement<HTMLParagraphElement>(root, 'answer')
    question.addEventListener('click', () => answer.classList.toggle('hidden'))
    const captured = observeScenario(root)

    question.click()

    await pause(80)
    expect(answer.classList.contains('hidden')).toBe(false)
    expect(deadClicks(captured)).toHaveLength(0)
  })

  it('flags prose the visitor mistakes for a link', async () => {
    const root = renderScenario(`
      <article class="mx-auto max-w-md p-4 text-sm text-gray-700">
        <p>
          Plans start at $12/month. For volume pricing,
          <span data-testid="contact" class="font-semibold text-blue-600">contact sales</span>
          and we will get back to you.
        </p>
      </article>
    `)
    const contact = scenarioElement<HTMLSpanElement>(root, 'contact')
    const captured = observeScenario(root)

    contact.click()

    await vi.waitFor(() => expect(deadClicks(captured)).toHaveLength(1))
    expect(deadClicks(captured)[0]?.target).toBe(contact)
  })

  it('does not flag a "Skip to comments" link that scrolls the thread into view', async () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-md p-4">
        <button data-testid="skip" class="mb-2 text-sm text-blue-600 underline">
          Skip to comments
        </button>
        <div data-testid="article" class="h-40 overflow-y-auto rounded border border-gray-200 p-3">
          <div class="h-[900px]">A very long product review…</div>
          <ol class="space-y-2 text-sm text-gray-600">
            <li>First comment</li>
          </ol>
        </div>
      </section>
    `)
    const article = scenarioElement<HTMLDivElement>(root, 'article')
    const skip = scenarioElement<HTMLButtonElement>(root, 'skip')
    skip.addEventListener('click', () => {
      article.scrollTop = article.scrollHeight
    })
    const captured = observeScenario(root, [
      click(),
      mutation(),
      scroll({ sampleInterval: 0 }),
      deadClick({ wait: 80 }),
    ])

    skip.click()

    await vi.waitFor(() =>
      expect(captured.some((event) => event.type === 'scroll')).toBe(true),
    )
    await pause(100)
    expect(deadClicks(captured)).toHaveLength(0)
  })

  it('tells a broken Save from a working Cancel in a full composition', async () => {
    const root = renderScenario(`
      <div data-testid="panel" class="mx-auto max-w-sm rounded-lg border border-gray-300 p-4">
        <h2 class="font-semibold">Notification settings</h2>
        <label class="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked /> Email me about mentions
        </label>
        <div class="mt-4 flex gap-2">
          <button data-testid="save" class="rounded bg-green-600 px-3 py-1 text-white">Save</button>
          <button data-testid="cancel" class="rounded border border-gray-300 px-3 py-1">Cancel</button>
        </div>
      </div>
    `)
    const panel = scenarioElement(root, 'panel')
    const save = scenarioElement<HTMLButtonElement>(root, 'save')
    const cancel = scenarioElement<HTMLButtonElement>(root, 'cancel')
    // Save's request dies upstream and the failure is swallowed; Cancel
    // really closes the panel.
    cancel.addEventListener('click', () => panel.replaceChildren())
    const captured = observeScenario(root, [
      click(),
      mutation(),
      scroll(),
      rageClick(),
      deadClick({ wait: 40 }),
    ])

    save.click()
    await vi.waitFor(() => expect(deadClicks(captured)).toHaveLength(1))
    expect(deadClicks(captured)[0]?.target).toBe(save)

    cancel.click()
    await pause(80)
    expect(deadClicks(captured)).toHaveLength(1)
  })
})
