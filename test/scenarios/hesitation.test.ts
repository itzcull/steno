import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { change, click, defineTracker, focus, formAbandonment, hesitation, submit } from '../../src'
import { pause, renderScenario, scenarioElement } from './support'

describe('hesitation scenarios', () => {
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

  function hesitationEvents(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'hesitation')
  }

  it('surfaces a shopper who stalls on the card number without entering it', async () => {
    const captured = observeWith([focus(), change(), hesitation({ dwell: 40 })])
    const root = renderScenario(`
      <section class="mx-auto max-w-sm rounded-xl border border-gray-200 p-6 shadow-sm">
        <h2 class="text-lg font-semibold">Payment</h2>
        <label class="mt-4 block text-sm font-medium">Card number
          <input data-testid="card-number" id="card-number" name="cardNumber" inputmode="numeric"
            placeholder="1234 5678 9012 3456"
            class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <button data-testid="pay" type="button"
          class="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Pay $49.00</button>
      </section>
    `)
    const cardNumber = scenarioElement<HTMLInputElement>(root, 'card-number')
    const pay = scenarioElement<HTMLButtonElement>(root, 'pay')

    // The shopper clicks into the card field, second-guesses the charge, and
    // clicks away without typing a digit.
    await userEvent.click(cardNumber)
    await pause(60)
    await userEvent.click(pay)

    const hesitations = hesitationEvents(captured)
    expect(hesitations).toHaveLength(1)
    expect(hesitations[0]?.target).toBe(cardNumber)
    expect(hesitations[0]?.detail.duration).toBeGreaterThanOrEqual(40)

    // The friction record is transport-safe and points at the stalled field.
    const evidence = JSON.parse(JSON.stringify(hesitations[0]?.detail.evidence))
    expect(evidence.map((entry: { type: string }) => entry.type)).toEqual(['focus', 'blur'])
    expect(evidence[0]).toMatchObject({ target: { tag: 'input', id: 'card-number' } })
  })

  it('treats a shopper who fills the card number as engaged, not hesitating', async () => {
    const captured = observeWith([focus(), change(), hesitation({ dwell: 40 })])
    const root = renderScenario(`
      <section class="mx-auto max-w-sm rounded-xl border border-gray-200 p-6 shadow-sm">
        <h2 class="text-lg font-semibold">Payment</h2>
        <label class="mt-4 block text-sm font-medium">Card number
          <input data-testid="card-number" name="cardNumber" inputmode="numeric"
            class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <button data-testid="pay" type="button"
          class="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Pay $49.00</button>
      </section>
    `)
    const cardNumber = scenarioElement<HTMLInputElement>(root, 'card-number')
    const pay = scenarioElement<HTMLButtonElement>(root, 'pay')

    // A moment of thought that ends in an actual entry is engagement, not
    // friction — even when the field lingers open past the dwell threshold.
    await userEvent.click(cardNumber)
    await userEvent.fill(cardNumber, '4242 4242 4242 4242')
    await pause(60)
    await userEvent.click(pay)

    expect(hesitationEvents(captured)).toHaveLength(0)
  })

  it('does not flag a visitor tabbing through a signup form reading the labels', async () => {
    const captured = observeWith([focus(), change(), hesitation({ dwell: 40 })])
    const root = renderScenario(`
      <form class="mx-auto max-w-sm space-y-3 rounded-xl border border-gray-200 p-6">
        <h2 class="text-lg font-semibold">Create your account</h2>
        <label class="block text-sm font-medium">Full name
          <input data-testid="name" name="name" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <label class="block text-sm font-medium">Work email
          <input data-testid="email" name="email" type="email" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <label class="block text-sm font-medium">Password
          <input data-testid="password" name="password" type="password" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
      </form>
    `)
    const name = scenarioElement<HTMLInputElement>(root, 'name')
    const email = scenarioElement<HTMLInputElement>(root, 'email')
    const password = scenarioElement<HTMLInputElement>(root, 'password')

    // Skimming the form: a glance at each label, then straight on to the next.
    name.focus()
    await pause(10)
    email.focus()
    await pause(10)
    password.focus()
    await pause(10)
    password.blur()

    expect(hesitationEvents(captured)).toHaveLength(0)
  })

  it('surfaces a visitor dwelling on the plan chooser without picking one', async () => {
    const captured = observeWith([focus(), change(), hesitation({ dwell: 40 })])
    const root = renderScenario(`
      <section class="mx-auto max-w-sm rounded-xl border border-gray-200 p-6">
        <h2 class="text-lg font-semibold">Choose your plan</h2>
        <label class="mt-4 block text-sm font-medium">Billing plan
          <select data-testid="plan" name="plan" class="mt-1 w-full rounded border border-gray-300 px-3 py-2">
            <option value="">Select a plan…</option>
            <option value="starter">Starter — $9/mo</option>
            <option value="pro">Pro — $29/mo</option>
            <option value="team">Team — $99/mo</option>
          </select>
        </label>
      </section>
    `)
    const plan = scenarioElement<HTMLSelectElement>(root, 'plan')

    // The visitor opens the plan chooser, weighs the tiers, and leaves without
    // committing to one.
    plan.focus()
    await pause(60)
    plan.blur()

    const hesitations = hesitationEvents(captured)
    expect(hesitations).toHaveLength(1)
    expect(hesitations[0]?.target).toBe(plan)
    const evidence = JSON.parse(JSON.stringify(hesitations[0]?.detail.evidence))
    expect(evidence[0]).toMatchObject({ type: 'focus', target: { tag: 'select' } })
  })

  it('names the stalled field in a full checkout and fires nothing else falsely', async () => {
    const captured = observeWith([
      focus(),
      change(),
      submit(),
      click(),
      hesitation({ dwell: 40 }),
      formAbandonment({ grace: 40 }),
    ])
    const root = renderScenario(`
      <form data-testid="checkout" class="mx-auto max-w-sm space-y-3 rounded-xl border border-gray-200 p-6">
        <h2 class="text-lg font-semibold">Checkout</h2>
        <label class="block text-sm font-medium">Name on card
          <input data-testid="cardholder" name="cardholder" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <label class="block text-sm font-medium">Card number
          <input data-testid="card-number" id="card-number" name="cardNumber" inputmode="numeric"
            class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <button data-testid="pay" type="submit"
          class="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Pay $49.00</button>
      </form>
    `)
    const checkout = scenarioElement<HTMLFormElement>(root, 'checkout')
    const cardholder = scenarioElement<HTMLInputElement>(root, 'cardholder')
    const cardNumber = scenarioElement<HTMLInputElement>(root, 'card-number')
    const pay = scenarioElement<HTMLButtonElement>(root, 'pay')
    // An SPA handles the submission client-side; the page never navigates.
    checkout.addEventListener('submit', (event) => event.preventDefault())

    // Name goes in promptly; the shopper then stalls on the card number but
    // submits anyway with what they have.
    await userEvent.fill(cardholder, 'Ada Lovelace')
    await userEvent.click(cardNumber)
    await pause(60)
    await userEvent.click(pay)
    await pause(80)

    // Hesitation names the card field alone — not the field they filled.
    const hesitations = hesitationEvents(captured)
    expect(hesitations).toHaveLength(1)
    expect(hesitations[0]?.target).toBe(cardNumber)

    // The submit was recorded, and a submitted form is never abandoned.
    expect(captured.some((event) => event.type === 'submit')).toBe(true)
    expect(captured.filter((event) => event.type === 'form-abandonment')).toHaveLength(0)
  })
})
