import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { change, defineTracker, focus, formAbandonment, submit } from '../src'

describe('form-abandonment detection', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startAbandonmentTracker(): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [focus(), change(), submit(), formAbandonment({ grace: 40 })],
    })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function renderForm(): { form: HTMLFormElement; email: HTMLInputElement; name: HTMLInputElement } {
    const form = document.createElement('form')
    form.addEventListener('submit', (event) => event.preventDefault())
    const email = document.createElement('input')
    email.name = 'email'
    const name = document.createElement('input')
    name.name = 'name'
    form.append(email, name)
    document.body.appendChild(form)
    return { form, email, name }
  }

  function fieldChanged(field: HTMLInputElement): void {
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function abandonments(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'form-abandonment')
  }

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it('reports a form engaged and then left without submitting', async () => {
    const captured = startAbandonmentTracker()
    const { form, email } = renderForm()

    email.focus()
    fieldChanged(email)
    email.blur()

    await vi.waitFor(() => expect(abandonments(captured)).toHaveLength(1))
    const event = abandonments(captured)[0]
    expect(event).toMatchObject({ type: 'form-abandonment', target: form })
    expect(event?.detail).toMatchObject({ changes: 1 })
    const evidence = JSON.parse(JSON.stringify(event?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual(['change', 'blur'])
  })

  it('a submitted form is not abandoned', async () => {
    const captured = startAbandonmentTracker()
    const { form, email } = renderForm()

    email.focus()
    fieldChanged(email)
    form.requestSubmit()
    email.blur()

    await pause(80)
    expect(abandonments(captured)).toHaveLength(0)
  })

  it('returning to the form cancels the pending abandonment', async () => {
    const captured = startAbandonmentTracker()
    const { email, name } = renderForm()

    email.focus()
    fieldChanged(email)
    email.blur()
    name.focus()

    await pause(80)
    expect(abandonments(captured)).toHaveLength(0)
  })

  it('merely browsing fields is not engagement', async () => {
    const captured = startAbandonmentTracker()
    const { email } = renderForm()

    email.focus()
    email.blur()

    await pause(80)
    expect(abandonments(captured)).toHaveLength(0)
  })

  it('cannot be composed without its feeds', () => {
    expect(() =>
      defineTracker({ interactions: [focus(), change(), formAbandonment()] }),
    ).toThrowError('requires "submit"')
  })
})
