/**
 * Wire contract between defineEvent() dispatch and the customEvents()
 * interaction (ADR-0008). The DOM is the bus: a single namespaced
 * CustomEvent type carries every defined event, so delivery survives
 * duplicate SDK copies on one page. Public wire contract — semver applies.
 */
export const CUSTOM_EVENT_TYPE = 'steno:event'

export interface CustomEventWireDetail {
  name: string
  payload: Record<string, unknown>
}
