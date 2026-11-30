import {
  DEFAULT_APP_FILE,
  FENCE_CLOSE,
  FENCE_OPEN,
  HONO_REQUEST,
  LEGACY_MARKER,
  RAW_FLAGS,
  RESPONSE_OPEN,
} from '../constants/index.js'
import { isRecord } from '../guard/index.js'
// The pure half of Honoman: text in, values out. Finding the `hono request` blocks of a
// Markdown document, reading and writing the command of one, and reading what the command
// printed.
import type { Block, Form, Output, StructuredOutput } from '../types/index.js'

function isFenceOpen(line: string | undefined) {
  return line !== undefined && FENCE_OPEN.test(line)
}

function isFenceClose(line: string | undefined) {
  return line !== undefined && FENCE_CLOSE.test(line)
}

/** The first line at or after `from` that closes a fence, or the line count. */
function findClose(lines: readonly string[], from: number) {
  const offset = lines.slice(from).findIndex((line) => isFenceClose(line))
  return offset === -1 ? lines.length : from + offset
}

/** The first line at or after `from` that is not empty. */
function skipBlank(lines: readonly string[], from: number) {
  const offset = lines.slice(from).findIndex((line) => line !== '')
  return offset === -1 ? lines.length : from + offset
}

function findResponse(lines: readonly string[], end: number): Block['response'] {
  const start = skipBlank(lines, end + 1)
  const open = lines[start] === LEGACY_MARKER ? skipBlank(lines, start + 1) : start
  if (!RESPONSE_OPEN.test(lines[open] ?? '')) return undefined
  const close = findClose(lines, open + 1)
  return close < lines.length ? { start, end: close } : undefined
}

/**
 * Finds every `hono request` block of a Markdown document, top to bottom.
 *
 * Only a fence at the start of a line counts, which is also what the Markdown preview of
 * VS Code is asked to match.
 */
export function findHonoRequestBlocks(text: string): readonly Block[] {
  const lines = text.split(/\r?\n/u)
  const blocks: Block[] = []
  let index = 0
  while (index < lines.length) {
    if (isFenceOpen(lines[index])) {
      const line = index
      const end = findClose(lines, line + 1)
      const code = lines.slice(line + 1, end).join('\n')
      if (HONO_REQUEST.test(code)) {
        const response = findResponse(lines, end)
        blocks.push({ line, end, code, ...(response ? { response } : {}) })
      }
      index = end
    }
    index += 1
  }
  return blocks
}

function parseJson(text: string): { readonly value: unknown } | undefined {
  try {
    const value: unknown = JSON.parse(text)
    return { value }
  } catch {
    return undefined
  }
}

/** Makes the output of a command ready to show. JSON is pretty-printed. */
export function parseOutput(output: string): Output {
  const text = output.trim()
  const parsed = parseJson(text)
  return parsed
    ? { lang: 'json', body: JSON.stringify(parsed.value, null, 2) }
    : { lang: 'text', body: text }
}

function parseBody(body: unknown): Output {
  if (typeof body === 'string') return parseOutput(body)
  if (body === undefined || body === null) return { lang: 'text', body: '' }
  return { lang: 'json', body: JSON.stringify(body, null, 2) }
}

/**
 * Reads the output of `hono request -J`, which is `{ status, body, headers }`. `body` is an
 * object when the response is JSON and a string otherwise.
 *
 * Anything of another shape (a build error, a command that never ran) is `undefined`, and
 * the caller shows the output as it is.
 */
export function parseJsonOutput(output: string): StructuredOutput | undefined {
  const parsed = parseJson(output)
  if (!parsed || !isRecord(parsed.value)) return undefined
  const { status, headers, body } = parsed.value
  if (typeof status !== 'number' || !isRecord(headers)) return undefined
  return {
    status,
    headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, String(v)])),
    ...parseBody(body),
  }
}

/** The response block written below a `hono request` block. */
export function formatResponse({ lang, body }: Output) {
  return [`\`\`\`${lang}`, body, '```'].join('\n')
}

/**
 * Splits a command into its arguments. Understands single quotes, double quotes, a
 * backslash escape and a line continuation (a backslash before a newline), which is what the
 * commands `buildCommand` writes are made of; it is not a shell.
 */
export function tokenize(code: string): readonly string[] {
  const tokens: string[] = []
  let current = ''
  // The quote character an argument is inside of, or '' outside quotes.
  let quote = ''
  // A quoted empty string is an argument too, which `current` alone cannot tell.
  let started = false
  let index = 0
  while (index < code.length) {
    const char = code.charAt(index)
    const next = code.charAt(index + 1)
    if (quote !== '') {
      if (char === quote) {
        quote = ''
      } else if (char === '\\' && quote === '"' && next !== '') {
        current += next
        index += 1
      } else {
        current += char
      }
    } else if (char === "'" || char === '"') {
      quote = char
      started = true
    } else if (char === '\\' && next === '\n') {
      index += 1
    } else if (char === '\\' && next !== '') {
      current += next
      index += 1
      started = true
    } else if (/\s/u.test(char)) {
      if (started || current !== '') tokens.push(current)
      current = ''
      started = false
    } else {
      current += char
      started = true
    }
    index += 1
  }
  if (started || current !== '') tokens.push(current)
  return tokens
}

function prettyJson(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

function compactJson(text: string) {
  try {
    return JSON.stringify(JSON.parse(text))
  } catch {
    return text
  }
}

/** Reads a `hono request` command into the values of a request form. */
export function parseCommand(code: string): Form {
  // The first two arguments are `hono` and `request`.
  const tokens = tokenize(code.trim()).slice(2)
  const headers: string[] = []
  let method = 'GET'
  let path = '/'
  let body = ''
  let file = ''
  let json = false
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const value = tokens[index + 1]
    if (token === '-X' || token === '--method') {
      method = value ?? 'GET'
      index += 1
    } else if (token === '-P' || token === '--path') {
      path = value ?? '/'
      index += 1
    } else if (token === '-H' || token === '--header') {
      headers.push(value ?? '')
      index += 1
    } else if (token === '-d' || token === '--data') {
      body = value ?? ''
      index += 1
    } else if (token === '-J' || token === '--json') {
      json = true
    } else if (!token.startsWith('-')) {
      file = token
    }
    index += 1
  }
  return {
    method: method.toUpperCase(),
    path,
    headers: headers.join('\n'),
    // A JSON body is pretty-printed so that it can be edited.
    body: prettyJson(body),
    file,
    json,
  }
}

function shellQuote(text: string) {
  return `'${text.replaceAll("'", String.raw`'\''`)}'`
}

/** Writes the values of a request form as a `hono request` command, one option per line. */
export function buildCommand(form: Form) {
  const first = [
    'hono request',
    ...(form.json ? ['-J'] : []),
    ...(form.method !== '' && form.method !== 'GET' ? [`-X ${form.method}`] : []),
    `-P ${/^[\w/.:{}%-]+$/u.test(form.path) ? form.path : shellQuote(form.path)}`,
  ].join(' ')
  const body = form.body.trim()
  const rest = [
    ...form.headers
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .map((line) => `-H ${shellQuote(line)}`),
    ...(body === '' ? [] : [`-d ${shellQuote(compactJson(body))}`]),
    form.file === '' ? DEFAULT_APP_FILE : form.file,
  ]
  if (rest.length === 1) return `${first} ${rest.join('')}`
  return [first, ...rest.map((line) => `  ${line}`)].join(' \\\n')
}

/**
 * Adds `-J` to a command, so that its output carries the status and the headers. A command
 * that has it already is returned as it is.
 *
 * `undefined` when the command has an option that changes what is printed: it is then run
 * as it is written.
 */
export function toJsonCommand(code: string) {
  const tokens = tokenize(code.trim())
  if (tokens.some((token) => RAW_FLAGS.has(token))) return undefined
  if (tokens.includes('-J') || tokens.includes('--json')) return code
  return code.replace(/^(?<command>\s*hono\s+request)\b/u, '$<command> -J')
}
