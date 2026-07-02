import type { Interaction } from '../types'

/**
 * Captures form submission attempts within the observed root. Capture-phase,
 * so SPA handlers that preventDefault() still register the attempt. The
 * detail carries form structure only, never field values (ADR-0013).
 */
export function submit(): Interaction {
  return {
    name: 'submit',
    setup({ root, emit }) {
      const onSubmit = (event: Event) => {
        const form = event.target instanceof HTMLFormElement ? event.target : null
        emit({
          type: 'submit',
          target: form,
          detail: { method: form?.method ?? null, action: form?.action ?? null },
        })
      }
      root.addEventListener('submit', onSubmit, { capture: true })
      return () => root.removeEventListener('submit', onSubmit, { capture: true })
    },
  }
}
