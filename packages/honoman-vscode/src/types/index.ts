// The types of Honoman, in one place: what the modules hand to one another. A value that is
// read from outside has its type from its schema (schema/index.ts).
import type { InferOutput } from 'valibot'

import type {
  FormSchema,
  HostMessageSchema,
  OutputSchema,
  PairSchema,
  PanelMessageSchema,
  RunResultSchema,
  StructuredOutputSchema,
} from '../schema/index.js'

/** A value nothing writes to, all the way down. */
type Immutable<T> = T extends object ? { readonly [K in keyof T]: Immutable<T[K]> } : T

/** A `hono request` block. Lines are 0-based. */
export type Block = {
  /** The line of the opening fence. */
  readonly line: number
  /** The line of the closing fence, or the line count when the fence is never closed. */
  readonly end: number
  /** The text between the fences. */
  readonly code: string
}

export type Pair = Immutable<InferOutput<typeof PairSchema>>

export type Form = Immutable<InferOutput<typeof FormSchema>>

export type Output = Immutable<InferOutput<typeof OutputSchema>>

export type StructuredOutput = Immutable<InferOutput<typeof StructuredOutputSchema>>

export type RunResult = Immutable<InferOutput<typeof RunResultSchema>>

export type PanelMessage = Immutable<InferOutput<typeof PanelMessageSchema>>

export type HostMessage = Immutable<InferOutput<typeof HostMessageSchema>>
