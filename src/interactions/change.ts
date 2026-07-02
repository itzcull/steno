import type { Interaction } from '../types'

function fieldKind(field: Element): string {
  return field instanceof HTMLInputElement ? field.type : field.tagName.toLowerCase()
}

/**
 * Captures form field changes within the observed root. The detail identifies
 * the field (`name`) and its kind (input type, `select`, `textarea`) — never
 * the value, checked state, or anything else the user entered (ADR-0013).
 */
export function change(): Interaction {
  return {
    name: 'change',
    setup({ root, emit }) {
      const onChange = (event: Event) => {
        const field = event.target instanceof Element ? event.target : null
        emit({
          type: 'change',
          target: field,
          detail: {
            name: field?.getAttribute('name') ?? null,
            kind: field === null ? null : fieldKind(field),
          },
        })
      }
      root.addEventListener('change', onChange, { capture: true })
      return () => root.removeEventListener('change', onChange, { capture: true })
    },
  }
}
