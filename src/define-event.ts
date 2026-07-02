import type { StandardSchemaV1 } from '@standard-schema/spec'
import { CUSTOM_EVENT_TYPE, type CustomEventWireDetail } from './custom-event-wire'

/**
 * Any Standard Schema v1 validator whose output is an event payload record
 * (zod ≥3.24, valibot ≥1.0, arktype ≥2.0, ... — see ADR-0007).
 */
export type EventSchema = StandardSchemaV1<unknown, Record<string, unknown>>

export interface DefineEventOptions<TSchema extends EventSchema> {
  /** Validates and parses every dispatched payload. */
  schema: TSchema
}

export interface DispatchOptions {
  /**
   * Where to dispatch. Must sit within a tracker's observed root to be
   * captured by it. Defaults to `document`.
   */
  target?: EventTarget
}

export interface DefinedEvent<TSchema extends EventSchema> {
  name: string
  /** Validate the payload and dispatch it to any tracker composing customEvents(). */
  dispatch: (payload: StandardSchemaV1.InferInput<TSchema>, options?: DispatchOptions) => void
}

/**
 * Define a custom domain event once; import and dispatch it anywhere without
 * a tracker reference (ADR-0008). Trackers opt in by composing customEvents().
 */
export function defineEvent<TSchema extends EventSchema>(
  name: string,
  options: DefineEventOptions<TSchema>,
): DefinedEvent<TSchema> {
  const { schema } = options
  return {
    name,
    dispatch(payload, dispatchOptions = {}) {
      const result = schema['~standard'].validate(payload)
      if (result instanceof Promise) {
        throw new Error(
          `[steno] event "${name}" uses an async validator; dispatch is synchronous (ADR-0007)`,
        )
      }
      if (result.issues) {
        const messages = result.issues.map((issue) => issue.message).join('; ')
        throw new Error(`[steno] invalid payload for event "${name}": ${messages}`, {
          cause: result.issues,
        })
      }
      // SSR: instrumentation must never break rendering (ADR-0008); invalid
      // payloads still throw above, so bugs surface everywhere.
      if (typeof document === 'undefined') return
      const target = dispatchOptions.target ?? document
      const detail: CustomEventWireDetail = { name, payload: result.value }
      target.dispatchEvent(new CustomEvent(CUSTOM_EVENT_TYPE, { detail }))
    },
  }
}
