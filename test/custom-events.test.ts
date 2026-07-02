import * as v from 'valibot'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { EventSchema, InteractionEvent, Tracker } from '../src'
import { customEvents, defineEvent, defineTracker } from '../src'

describe('custom event dispatch', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startCustomEventTracker(): InteractionEvent[] {
    tracker = defineTracker({ interactions: [customEvents()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  const planUpgraded = defineEvent('plan-upgraded', {
    schema: z.object({ plan: z.string(), seats: z.number().int().positive() }),
  })

  it('delivers a dispatched event to subscribers when customEvents() is composed', () => {
    const captured = startCustomEventTracker()

    planUpgraded.dispatch({ plan: 'team', seats: 5 })

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({
      type: 'plan-upgraded',
      detail: { plan: 'team', seats: 5 },
    })
    expect(captured[0]?.timestamp).toBeTypeOf('number')
  })

  it('delivers each defined event under its own name', () => {
    const captured = startCustomEventTracker()
    const trialStarted = defineEvent('trial-started', {
      schema: z.object({ plan: z.string() }),
    })

    planUpgraded.dispatch({ plan: 'team', seats: 5 })
    trialStarted.dispatch({ plan: 'starter' })

    expect(captured.map((event) => event.type)).toEqual(['plan-upgraded', 'trial-started'])
  })

  it('captures nothing when the tracker does not compose customEvents()', () => {
    tracker = defineTracker({ interactions: [] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()

    planUpgraded.dispatch({ plan: 'team', seats: 5 })

    expect(captured).toHaveLength(0)
  })

  it('captures nothing when dispatched before the tracker starts', () => {
    tracker = defineTracker({ interactions: [customEvents()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))

    planUpgraded.dispatch({ plan: 'team', seats: 5 })

    expect(captured).toHaveLength(0)
  })

  it('rejects a payload that does not satisfy the schema and delivers nothing', () => {
    const captured = startCustomEventTracker()

    expect(() =>
      planUpgraded.dispatch({ plan: 'team', seats: -1 }),
    ).toThrowError(/plan-upgraded/)
    expect(captured).toHaveLength(0)
  })

  it('delivers the parsed payload, applying validator defaults', () => {
    const captured = startCustomEventTracker()
    const searchSubmitted = defineEvent('search-submitted', {
      schema: z.object({ term: z.string(), source: z.string().default('web') }),
    })

    searchSubmitted.dispatch({ term: 'analytics' })

    expect(captured[0]?.detail).toEqual({ term: 'analytics', source: 'web' })
  })

  it('accepts any Standard Schema validator, not just one vendor', () => {
    const captured = startCustomEventTracker()
    const checkoutOpened = defineEvent('checkout-opened', {
      schema: v.object({ cartValue: v.number() }),
    })

    checkoutOpened.dispatch({ cartValue: 99 })

    expect(captured[0]).toMatchObject({
      type: 'checkout-opened',
      detail: { cartValue: 99 },
    })
  })

  it('rejects schemas that validate asynchronously', () => {
    startCustomEventTracker()
    const asyncSchema: EventSchema = {
      '~standard': {
        version: 1,
        vendor: 'test-async',
        validate: async (value) => ({ value: value as Record<string, unknown> }),
      },
    }
    const backgroundSync = defineEvent('background-sync', { schema: asyncSchema })

    expect(() => backgroundSync.dispatch({})).toThrowError(/background-sync/)
  })

  it('reaches a widget-scoped tracker only when dispatched at a target within its root', () => {
    const widget = document.createElement('div')
    document.body.appendChild(widget)
    tracker = defineTracker({ interactions: [customEvents()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start({ root: widget })

    planUpgraded.dispatch({ plan: 'team', seats: 5 }) // document: outside the widget root
    planUpgraded.dispatch({ plan: 'team', seats: 5 }, { target: widget })

    expect(captured).toHaveLength(1)
  })
})
