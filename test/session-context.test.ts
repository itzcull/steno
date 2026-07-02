import { afterEach, describe, expect, expectTypeOf, it } from 'vitest'
import { z } from 'zod'
import type { InteractionEvent, Tracker, TrackerContext } from '../src'
import { click, customEvents, defineEvent, defineTracker } from '../src'

describe('session context', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function startTracker(initialContext?: TrackerContext): InteractionEvent[] {
    tracker = defineTracker({
      interactions: [click(), customEvents()],
      ...(initialContext === undefined ? {} : { context: initialContext }),
    })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    tracker.start()
    return captured
  }

  const feedbackGiven = defineEvent('feedback-given', {
    schema: z.object({ score: z.number() }),
  })

  it('stamps the current context onto interaction events', () => {
    const captured = startTracker()
    tracker?.setContext({ userId: 'u_1' })

    document.body.click()

    expect(captured[0]?.context).toEqual({ userId: 'u_1' })
  })

  it('stamps the current context onto custom events', () => {
    const captured = startTracker()
    tracker?.setContext({ userId: 'u_1' })

    feedbackGiven.dispatch({ score: 9 })

    expect(captured[0]?.context).toEqual({ userId: 'u_1' })
    expect(captured[0]?.detail).toEqual({ score: 9 })
  })

  it('carries the initial context option before any setContext call', () => {
    const captured = startTracker({ app: 'dashboard' })

    document.body.click()

    expect(captured[0]?.context).toEqual({ app: 'dashboard' })
  })

  it('carries an empty context when none was ever provided', () => {
    const captured = startTracker()

    document.body.click()

    expect(captured[0]?.context).toEqual({})
  })

  it('merges successive setContext calls', () => {
    const captured = startTracker({ app: 'dashboard' })
    tracker?.setContext({ userId: 'u_1' })
    tracker?.setContext({ accountId: 'a_9' })

    document.body.click()

    expect(captured[0]?.context).toEqual({ app: 'dashboard', userId: 'u_1', accountId: 'a_9' })
  })

  it('removes a key when setContext receives undefined for it', () => {
    const captured = startTracker()
    tracker?.setContext({ userId: 'u_1', accountId: 'a_9' })
    tracker?.setContext({ accountId: undefined })

    document.body.click()

    expect(captured[0]?.context).toEqual({ userId: 'u_1' })
  })

  it('restores the initial context on clearContext, shedding session identity', () => {
    const captured = startTracker({ app: 'dashboard' })
    tracker?.setContext({ userId: 'u_1' })

    tracker?.clearContext()
    document.body.click()

    expect(captured[0]?.context).toEqual({ app: 'dashboard' })
  })

  it('never alters already-delivered events on later setContext calls', () => {
    const captured = startTracker()
    tracker?.setContext({ userId: 'u_1' })
    document.body.click()

    tracker?.setContext({ userId: 'u_2' })

    expect(captured[0]?.context).toEqual({ userId: 'u_1' })
  })

  it('types context end-to-end via the TrackerOptions generic', () => {
    interface AppContext {
      app: string
      userId?: string
    }
    const typedTracker = defineTracker<AppContext>({
      interactions: [click()],
      context: { app: 'dashboard' },
    })
    typedTracker.setContext({ userId: 'u_1' })
    typedTracker.subscribe((event) => {
      expectTypeOf(event.context).toEqualTypeOf<AppContext>()
    })
    const compileTimeOnly = () => {
      // @ts-expect-error keys outside AppContext are rejected
      typedTracker.setContext({ unknownKey: true })
      // @ts-expect-error initial context must satisfy AppContext
      defineTracker<AppContext>({ interactions: [], context: { app: 42 } })
    }
    void compileTimeOnly

    const events: InteractionEvent<AppContext>[] = []
    typedTracker.subscribe((event) => events.push(event))
    typedTracker.start()
    document.body.click()
    typedTracker.stop()

    expect(events[0]?.context).toEqual({ app: 'dashboard', userId: 'u_1' })
  })
})
