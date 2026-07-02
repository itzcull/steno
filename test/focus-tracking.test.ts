import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { defineTracker, focus } from '../src'

describe('focus tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startFocusTracker(): InteractionEvent[] {
    tracker = defineTracker({ interactions: [focus()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderInput(name: string): HTMLInputElement {
    const input = document.createElement('input')
    input.name = name
    document.body.appendChild(input)
    return input
  }

  it('reports an element gaining and losing focus', () => {
    const captured = startFocusTracker()
    const input = renderInput('email')

    input.focus()
    input.blur()

    expect(captured.map((event) => event.type)).toEqual(['focus', 'blur'])
    expect(captured[0]?.target).toBe(input)
    expect(captured[1]?.target).toBe(input)
  })

  it('follows focus as the user moves between fields', () => {
    const captured = startFocusTracker()
    const email = renderInput('email')
    const password = renderInput('password')

    email.focus()
    password.focus()

    expect(captured.map((event) => [event.type, event.target])).toEqual([
      ['focus', email],
      ['blur', email],
      ['focus', password],
    ])
  })
})
