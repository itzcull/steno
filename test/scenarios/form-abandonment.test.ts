import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Interaction, InteractionEvent, Tracker } from '../../src'
import { change, click, defineTracker, focus, formAbandonment, submit } from '../../src'
import { pause, renderScenario, scenarioElement } from './support'

describe('form abandonment scenarios', () => {
  let tracker: Tracker | undefined

  // A short, deterministic grace window keeps the pauses in these scenarios
  // well under a second while still exercising the real timer.
  const GRACE = 40

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function observeWith(extra: Interaction[] = [], grace = GRACE): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [focus(), change(), submit(), formAbandonment({ grace }), ...extra],
    })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  function abandonments(captured: InteractionEvent[]): InteractionEvent[] {
    return captured.filter((event) => event.type === 'form-abandonment')
  }

  // Real forms preventDefault so submitting never navigates the test page.
  function guardSubmit(form: HTMLFormElement): void {
    form.addEventListener('submit', (event) => event.preventDefault())
  }

  it('counts the fields a visitor filled before clicking off to browse the nav', async () => {
    const root = renderScenario(`
      <div class="min-h-screen bg-gray-50">
        <nav class="flex items-center gap-6 border-b border-gray-200 px-6 py-4">
          <span class="font-semibold">Acme</span>
          <button data-testid="nav-pricing" class="text-sm text-gray-600">Pricing</button>
          <button data-testid="nav-docs" class="text-sm text-gray-600">Docs</button>
        </nav>
        <main class="mx-auto mt-10 max-w-sm">
          <form data-testid="signup" class="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h1 class="text-lg font-semibold">Create your account</h1>
            <label class="block text-sm font-medium">Work email
              <input data-testid="email" name="email" type="email" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label class="block text-sm font-medium">Full name
              <input data-testid="full-name" name="name" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label class="block text-sm font-medium">Password
              <input data-testid="password" name="password" type="password" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <button type="submit" class="w-full rounded bg-indigo-600 px-4 py-2 font-medium text-white">Sign up</button>
          </form>
        </main>
      </div>
    `)
    const signup = scenarioElement<HTMLFormElement>(root, 'signup')
    guardSubmit(signup)
    const email = scenarioElement<HTMLInputElement>(root, 'email')
    const fullName = scenarioElement<HTMLInputElement>(root, 'full-name')
    // Compose click tracking too: the abandonment must coexist with it cleanly.
    const captured = observeWith([click()])

    // Two fields in, the password still blank, the visitor wanders to the nav.
    await userEvent.fill(email, 'jane@work.com')
    await userEvent.fill(fullName, 'Jane Doe')
    await userEvent.click(scenarioElement(root, 'nav-pricing'))

    await vi.waitFor(() => expect(abandonments(captured)).toHaveLength(1))
    const event = abandonments(captured)[0]
    expect(event).toMatchObject({ type: 'form-abandonment', target: signup })
    expect(event?.detail.changes).toBe(2)
    expect(event?.detail.duration).toBeTypeOf('number')

    // Evidence is the two edits plus the departing blur, transport-safe.
    const wire = JSON.parse(JSON.stringify(event?.detail.evidence))
    expect(wire.map((entry: { type: string }) => entry.type)).toEqual(['change', 'change', 'blur'])
    expect(wire[0]).toMatchObject({ type: 'change', target: { tag: 'input' } })

    // The nav browsing was tracked alongside, without a second abandonment.
    expect(captured.map((entry) => entry.type)).toContain('click')
  })

  it('never flags a newsletter form the visitor actually submitted', async () => {
    const root = renderScenario(`
      <section class="mx-auto max-w-md rounded-xl border border-gray-200 p-6 text-center">
        <h2 class="text-lg font-semibold">Stay in the loop</h2>
        <p class="mt-1 text-sm text-gray-500">Product news, once a month.</p>
        <form data-testid="newsletter" class="mt-4 flex gap-2">
          <input data-testid="subscribe-email" name="email" type="email" placeholder="you@work.com" class="flex-1 rounded border border-gray-300 px-3 py-2" />
          <button data-testid="subscribe" type="submit" class="rounded bg-emerald-600 px-4 py-2 font-medium text-white">Subscribe</button>
        </form>
      </section>
    `)
    const newsletter = scenarioElement<HTMLFormElement>(root, 'newsletter')
    guardSubmit(newsletter)
    const email = scenarioElement<HTMLInputElement>(root, 'subscribe-email')
    const captured = observeWith()

    // Types an address and completes the subscribe.
    await userEvent.fill(email, 'jane@work.com')
    await userEvent.click(scenarioElement(root, 'subscribe'))

    await vi.waitFor(() => expect(captured.some((event) => event.type === 'submit')).toBe(true))
    await pause(2 * GRACE)
    expect(abandonments(captured)).toHaveLength(0)
  })

  it('clears the pending abandonment when a distracted visitor returns to finish', async () => {
    const root = renderScenario(`
      <div class="mx-auto max-w-md">
        <header class="mb-4 flex justify-end">
          <button data-testid="notifications" class="rounded-full border border-gray-300 p-2 text-sm">Notifications</button>
        </header>
        <form data-testid="contact" class="space-y-4 rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold">Contact sales</h2>
          <label class="block text-sm font-medium">Work email
            <input data-testid="contact-email" name="email" type="email" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <label class="block text-sm font-medium">Company
            <input data-testid="company" name="company" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <button type="submit" class="rounded bg-indigo-600 px-4 py-2 text-white">Request demo</button>
        </form>
      </div>
    `)
    const contact = scenarioElement<HTMLFormElement>(root, 'contact')
    guardSubmit(contact)
    const email = scenarioElement<HTMLInputElement>(root, 'contact-email')
    const company = scenarioElement<HTMLInputElement>(root, 'company')
    // A generous grace window: the return must land inside it even when CDP
    // round-trips run slow under full-suite load.
    const returnGrace = 300
    const captured = observeWith([], returnGrace)

    // Starts the form, glances at a notification, then comes back to finish.
    await userEvent.fill(email, 'jane@work.com')
    await userEvent.click(scenarioElement(root, 'notifications'))
    await userEvent.fill(company, 'Acme Inc')

    // Returning re-focused a field within the grace window, cancelling it.
    await pause(returnGrace + 80)
    expect(abandonments(captured)).toHaveLength(0)
  })

  it('does not flag a visitor who reads the fields but types nothing', async () => {
    const root = renderScenario(`
      <div class="mx-auto max-w-md">
        <nav class="mb-4">
          <button data-testid="back" class="text-sm text-gray-600">Back to all roles</button>
        </nav>
        <form data-testid="application" class="space-y-4 rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold">Apply for this role</h2>
          <label class="block text-sm font-medium">Full name
            <input data-testid="app-name" name="name" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <label class="block text-sm font-medium">Email
            <input data-testid="app-email" name="email" type="email" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <label class="block text-sm font-medium">LinkedIn URL
            <input data-testid="app-linkedin" name="linkedin" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <button type="submit" class="rounded bg-rose-600 px-4 py-2 text-white">Submit application</button>
        </form>
      </div>
    `)
    const application = scenarioElement<HTMLFormElement>(root, 'application')
    guardSubmit(application)
    const captured = observeWith()

    // Clicks through each field reading its label, enters nothing, then leaves.
    await userEvent.click(scenarioElement(root, 'app-name'))
    await userEvent.click(scenarioElement(root, 'app-email'))
    await userEvent.click(scenarioElement(root, 'app-linkedin'))
    await userEvent.click(scenarioElement(root, 'back'))

    await pause(2 * GRACE)
    expect(abandonments(captured)).toHaveLength(0)
    // Fields were visited (focus captured) but never engaged (no change).
    expect(captured.some((event) => event.type === 'focus')).toBe(true)
    expect(captured.filter((event) => event.type === 'change')).toHaveLength(0)
  })

  it('reports only the form that was engaged and left when two share a page', async () => {
    const root = renderScenario(`
      <div class="mx-auto grid max-w-3xl gap-6 p-6 md:grid-cols-2">
        <form data-testid="login" class="space-y-4 rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold">Sign in</h2>
          <label class="block text-sm font-medium">Username
            <input data-testid="username" name="username" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <label class="block text-sm font-medium">Password
            <input data-testid="login-password" name="password" type="password" class="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <button type="submit" class="rounded bg-gray-900 px-4 py-2 text-white">Log in</button>
        </form>
        <form data-testid="feedback" class="space-y-4 rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold">Send feedback</h2>
          <label class="block text-sm font-medium">Your message
            <textarea data-testid="message" name="message" rows="4" class="mt-1 w-full rounded border border-gray-300 px-3 py-2"></textarea>
          </label>
          <button type="submit" class="rounded bg-blue-600 px-4 py-2 text-white">Send</button>
        </form>
      </div>
    `)
    const login = scenarioElement<HTMLFormElement>(root, 'login')
    const feedback = scenarioElement<HTMLFormElement>(root, 'feedback')
    guardSubmit(login)
    guardSubmit(feedback)
    const message = scenarioElement<HTMLTextAreaElement>(root, 'message')
    const captured = observeWith()

    // Starts writing feedback, then jumps over to the login form instead.
    await userEvent.fill(message, 'Loving the new dashboard, but exports are slow.')
    await userEvent.click(scenarioElement(root, 'username'))

    await vi.waitFor(() => expect(abandonments(captured)).toHaveLength(1))
    const event = abandonments(captured)[0]
    // Only the engaged-and-left feedback form is flagged; the untouched login
    // form — even though focus moved into it — stays silent.
    expect(event?.target).toBe(feedback)
    expect(event?.target).not.toBe(login)
    expect(event?.detail.changes).toBe(1)
  })
})
