import { serializeInteractionEvent } from '../serialize-interaction-event'
import type { Interaction, InteractionEvent } from '../types'

export interface FormAbandonmentOptions {
  /**
   * Grace period, in milliseconds, after focus leaves an engaged form
   * before it counts as abandoned. Returning focus or submitting cancels it.
   */
  grace?: number
}

const DEFAULT_GRACE = 10_000
const MAX_EVIDENCE_CHANGES = 10

interface FormVisit {
  changes: InteractionEvent<object>[]
  changeCount: number
  timer: ReturnType<typeof setTimeout> | undefined
}

function formOf(target: Element | null): HTMLFormElement | null {
  if (target === null) return null
  const field = target as Element & { form?: unknown }
  if (field.form instanceof HTMLFormElement) return field.form
  return target.closest('form')
}

/**
 * Derives form abandonment — fields changed on a form that never submits
 * before focus leaves it — from the captured focus, change, and submit
 * streams (ADR-0011). Engagement means at least one change: text inputs
 * commit their change on focusout, so type-then-leave is caught. Leaving by
 * closing the tab emits nothing client-side; that tail belongs to the
 * warehouse.
 */
export function formAbandonment(options: FormAbandonmentOptions = {}): Interaction {
  const { grace = DEFAULT_GRACE } = options
  return {
    name: 'form-abandonment',
    requires: ['focus', 'change', 'submit'],
    setup({ emit, observe }) {
      const visits = new Map<HTMLFormElement, FormVisit>()

      const cancelTimer = (visit: FormVisit | undefined) => {
        if (visit?.timer === undefined) return
        clearTimeout(visit.timer)
        visit.timer = undefined
      }

      const unobserve = observe((event) => {
        if (event.type === 'submit') {
          if (event.target instanceof HTMLFormElement) {
            cancelTimer(visits.get(event.target))
            visits.delete(event.target)
          }
          return
        }
        const form = formOf(event.target)
        if (form === null) return
        if (event.type === 'change') {
          let visit = visits.get(form)
          if (visit === undefined) {
            visit = { changes: [], changeCount: 0, timer: undefined }
            visits.set(form, visit)
          }
          cancelTimer(visit)
          visit.changeCount += 1
          visit.changes.push(event)
          if (visit.changes.length > MAX_EVIDENCE_CHANGES) visit.changes.shift()
          return
        }
        if (event.type === 'focus') {
          cancelTimer(visits.get(form))
          return
        }
        if (event.type !== 'blur') return
        const visit = visits.get(form)
        if (visit === undefined || visit.changeCount === 0) return
        cancelTimer(visit)
        visit.timer = setTimeout(() => {
          visits.delete(form)
          const first = visit.changes[0]
          emit({
            type: 'form-abandonment',
            target: form,
            detail: {
              changes: visit.changeCount,
              duration: event.timestamp - (first?.timestamp ?? event.timestamp),
              evidence: [...visit.changes, event].map(serializeInteractionEvent),
            },
          })
        }, grace)
      })

      return () => {
        for (const visit of visits.values()) cancelTimer(visit)
        visits.clear()
        unobserve()
      }
    },
  }
}
