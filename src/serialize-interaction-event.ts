import type { InteractionEvent, TrackerContext } from './types'

/**
 * Serializable stand-in for a live target element (ADR-0010).
 */
export interface ElementDescriptor {
  tag: string
  id: string | null
  classes: string[]
}

/**
 * An InteractionEvent that survives JSON.stringify: the live target element
 * is reduced to a descriptor.
 */
export interface SerializedInteractionEvent {
  type: string
  target: ElementDescriptor | null
  timestamp: number
  detail: Record<string, unknown>
  context: TrackerContext
}

function describeElement(element: Element): ElementDescriptor {
  return {
    tag: element.tagName.toLowerCase(),
    id: element.id === '' ? null : element.id,
    classes: Array.from(element.classList),
  }
}

/**
 * Convert a captured event into a transport-safe record: the live target
 * element becomes a plain descriptor so the whole record survives
 * JSON.stringify. Used by the buffered transport (ADR-0010) and by derived
 * behaviours embedding evidence snapshots (ADR-0011).
 */
export function serializeInteractionEvent(
  event: InteractionEvent<object>,
): SerializedInteractionEvent {
  return {
    type: event.type,
    target: event.target === null ? null : describeElement(event.target),
    timestamp: event.timestamp,
    detail: event.detail,
    context: { ...event.context } as TrackerContext,
  }
}
