import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { change, defineTracker, focus, hesitation } from '../src'

describe('hesitation detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startHesitationTracker(): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [focus(), change(), hesitation({ dwell: 40 })],
    })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderInput(): HTMLInputElement {
    const input = document.createElement('input')
    input.name = 'email'
    document.body.appendChild(input)
    return input
  }

  function hesitationEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'hesitation')
  }

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it('reports dwelling on a field without changing it', async () => {
    const captured = startHesitationTracker()
    const input = renderInput()

    input.focus()
    await pause(60)
    input.blur()

    const events = hesitationEvents(captured)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'hesitation', target: input })
    expect(events[0]?.detail.duration).toBeGreaterThanOrEqual(40)
    const evidence = JSON.parse(JSON.stringify(events[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual(['focus', 'blur'])
  })

  it('changing the field is not hesitation', async () => {
    const captured = startHesitationTracker()
    const input = renderInput()

    input.focus()
    await pause(60)
    input.dispatchEvent(new Event('change', { bubbles: true }))
    input.blur()

    expect(hesitationEvents(captured)).toHaveLength(0)
  })

  it('a quick visit is not hesitation', () => {
    const captured = startHesitationTracker()
    const input = renderInput()

    input.focus()
    input.blur()

    expect(hesitationEvents(captured)).toHaveLength(0)
  })

  it('cannot be composed without its feeds', () => {
    expect(() => defineTracker({ interactions: [focus(), hesitation()] })).toThrowError(
      'requires "change"',
    )
  })
})
