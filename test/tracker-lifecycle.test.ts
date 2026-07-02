import { afterEach, describe, expect, it } from 'vitest'
import type { InteractionEvent, Tracker } from '../src'
import { click, defineTracker } from '../src'

describe('tracker lifecycle', () => {
  let tracker: Tracker | undefined

  afterEach(() => {
    tracker?.stop()
    document.body.innerHTML = ''
  })

  function defineClickTracker(): InteractionEvent[] {
    tracker = defineTracker({ interactions: [click()] })
    const captured: InteractionEvent[] = []
    tracker.subscribe((event) => captured.push(event))
    return captured
  }

  it('captures nothing before start() is called', () => {
    const captured = defineClickTracker()

    document.body.click()

    expect(captured).toHaveLength(0)
  })

  it('stops capturing after stop() is called', () => {
    const captured = defineClickTracker()
    tracker?.start()
    document.body.click()

    tracker?.stop()
    document.body.click()

    expect(captured).toHaveLength(1)
  })

  it('captures again when restarted after a stop', () => {
    const captured = defineClickTracker()
    tracker?.start()
    tracker?.stop()

    tracker?.start()
    document.body.click()

    expect(captured).toHaveLength(1)
  })

  it('does not duplicate capture when start() is called twice', () => {
    const captured = defineClickTracker()
    tracker?.start()
    tracker?.start()

    document.body.click()

    expect(captured).toHaveLength(1)
  })

  it('observes only the given root when one is provided', () => {
    const captured = defineClickTracker()
    const widget = document.createElement('div')
    const outside = document.createElement('div')
    document.body.append(widget, outside)
    tracker?.start({ root: widget })

    outside.click()
    widget.click()

    expect(captured).toHaveLength(1)
    expect(captured[0]?.target).toBe(widget)
  })

  it('stops delivering events to a listener after it unsubscribes', () => {
    tracker = defineTracker({ interactions: [click()] })
    const captured: InteractionEvent[] = []
    const unsubscribe = tracker.subscribe((event) => captured.push(event))
    tracker.start()
    document.body.click()

    unsubscribe()
    document.body.click()

    expect(captured).toHaveLength(1)
  })
})
