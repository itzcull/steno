import { afterEach, describe, expect, it } from 'vitest'
import type { Interaction, InteractionEvent, Tracker } from '../src'
import { click, defineTracker } from '../src'

describe('derived interactions', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  // A minimal derivation, written the way a third-party author would:
  // observe the captured stream, recognize a pattern, emit a new event.
  function echoClicks(): Interaction {
    return {
      name: 'echo-clicks',
      requires: ['click'],
      setup({ emit, observe }) {
        return observe((event) => {
          if (event.type !== 'click') return
          emit({ type: 'echo', target: event.target, detail: { of: event.type } })
        })
      },
    }
  }

  function startTracker(interactions: Interaction[]): InteractionEvent[] {
    tracker = defineTracker({ interactions, context: { app: 'test' } })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderButton(): HTMLButtonElement {
    const button = document.createElement('button')
    document.body.appendChild(button)
    return button
  }

  it('derives new events by observing the captured stream', () => {
    const captured = startTracker([click(), echoClicks()])

    renderButton().click()

    expect(captured.map((event) => event.type)).toEqual(['click', 'echo'])
    expect(captured[1]?.detail).toEqual({ of: 'click' })
  })

  it('stamps derived events with timestamp and session context like any event', () => {
    const captured = startTracker([click(), echoClicks()])
    const button = renderButton()

    button.click()

    expect(captured[1]).toMatchObject({ target: button, context: { app: 'test' } })
    expect(captured[1]?.timestamp).toBeTypeOf('number')
  })

  it('fails fast when a required interaction is missing from the composition', () => {
    expect(() => defineTracker({ interactions: [echoClicks()] })).toThrowError(
      '[steno] interaction "echo-clicks" requires "click"',
    )
  })

  it('does not duplicate derivations across a stop and restart', () => {
    const captured = startTracker([click(), echoClicks()])
    tracker?.stop()
    tracker?.start()

    renderButton().click()

    expect(captured.map((event) => event.type)).toEqual(['click', 'echo'])
  })
})
