// Reads values that come without a type: a message between the panel and the extension, the
// output of a command.
import type {
  Form,
  HostMessage,
  Output,
  Pair,
  PanelMessage,
  RunResult,
  StructuredOutput,
} from '../types/index.js'

/** An object that is not an array: something with keys to read. */
export function isRecord(value: unknown): value is { readonly [k: string]: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPair(value: unknown): value is Pair {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'string'
  )
}

function isPairs(value: unknown): value is readonly Pair[] {
  return Array.isArray(value) && value.every((item) => isPair(item))
}

/** The headers of a response: every value as a string. */
export function toHeaders(value: { readonly [k: string]: unknown }) {
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)]))
}

function toForm(value: unknown): Form | undefined {
  if (!isRecord(value)) return undefined
  const { method, path, query, headers, body, file, json } = value
  if (
    typeof method !== 'string' ||
    typeof path !== 'string' ||
    !isPairs(query) ||
    !isPairs(headers) ||
    typeof body !== 'string' ||
    typeof file !== 'string' ||
    typeof json !== 'boolean'
  ) {
    return undefined
  }
  return { method, path, query, headers, body, file, json }
}

function toResponse(value: unknown): Output | StructuredOutput | undefined {
  if (!isRecord(value)) return undefined
  const { lang, body, status, headers } = value
  if ((lang !== 'json' && lang !== 'text') || typeof body !== 'string') return undefined
  if (typeof status !== 'number' || !isRecord(headers)) return { lang, body }
  return { lang, body, status, headers: toHeaders(headers) }
}

function toRunResult(value: unknown): RunResult | undefined {
  if (!isRecord(value) || typeof value.time !== 'number') return undefined
  const response = toResponse(value.response)
  return response && { response, time: value.time }
}

/** A message of the extension, or `undefined` when it is not one. */
export function toPanelMessage(value: unknown): PanelMessage | undefined {
  if (!isRecord(value)) return undefined
  if (value.type === 'busy') return { type: 'busy', busy: value.busy === true }
  if (value.type === 'result') return { type: 'result', result: toRunResult(value.result) }
  const form = value.type === 'load' ? toForm(value.form) : undefined
  return form && { type: 'load', form }
}

/** A message of the panel, or `undefined` when it is not one. */
export function toHostMessage(value: unknown): HostMessage | undefined {
  if (!isRecord(value)) return undefined
  if (value.type === 'ready') return { type: 'ready' }
  if (value.type === 'copy' && typeof value.text === 'string') {
    return { type: 'copy', text: value.text }
  }
  const form = value.type === 'send' ? toForm(value.form) : undefined
  return form && { type: 'send', form }
}
