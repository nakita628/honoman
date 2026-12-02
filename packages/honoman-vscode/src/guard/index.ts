// Reads values that come without a type.
import type { BaseIssue, BaseSchema, InferOutput } from 'valibot'
import { safeParse } from 'valibot'

/** An object that is not an array: something with keys to read. */
export function isRecord(value: unknown): value is { readonly [k: string]: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** `value` as `schema` reads it, or `undefined` when it is not of that shape. */
export function read<const TSchema extends BaseSchema<unknown, unknown, BaseIssue<unknown>>>(
  schema: TSchema,
  value: unknown,
): InferOutput<TSchema> | undefined {
  const parsed = safeParse(schema, value)
  return parsed.success ? parsed.output : undefined
}
