import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { change, defineTracker, submit } from '../src'

describe('form tracking', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startFormTracker(): InteractionEvent[] {
    tracker = defineTracker({ interactions: [submit(), change()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderForm(): HTMLFormElement {
    const form = document.createElement('form')
    form.method = 'post'
    form.action = '/signup'
    // The page under test must not navigate away.
    form.addEventListener('submit', (event) => event.preventDefault())
    document.body.appendChild(form)
    return form
  }

  it('reports a submission attempt even when the app prevents navigation', () => {
    const captured = startFormTracker()
    const form = renderForm()

    form.requestSubmit()

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'submit', target: form })
    expect(captured[0]?.detail).toEqual({ method: 'post', action: `${location.origin}/signup` })
  })

  it('reports which field changed and what kind of field it is', () => {
    const captured = startFormTracker()
    const form = renderForm()
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.name = 'newsletter'
    form.appendChild(checkbox)

    checkbox.click()

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({ type: 'change', target: checkbox })
    expect(captured[0]?.detail).toEqual({ name: 'newsletter', kind: 'checkbox' })
  })

  it('identifies non-input fields by their element kind', () => {
    const captured = startFormTracker()
    const form = renderForm()
    const select = document.createElement('select')
    select.name = 'plan'
    select.append(new Option('Starter', 'starter'), new Option('Team', 'team'))
    form.appendChild(select)

    select.value = 'team'
    select.dispatchEvent(new Event('change', { bubbles: true }))

    expect(captured[0]?.detail).toEqual({ name: 'plan', kind: 'select' })
  })

  it('never carries what the user entered', () => {
    const captured = startFormTracker()
    const form = renderForm()
    const input = document.createElement('input')
    input.type = 'email'
    input.name = 'email'
    form.appendChild(input)

    input.value = 'ada@example.com'
    input.dispatchEvent(new Event('change', { bubbles: true }))
    form.requestSubmit()

    expect(captured).toHaveLength(2)
    expect(JSON.stringify(captured)).not.toContain('ada@example.com')
  })
})
