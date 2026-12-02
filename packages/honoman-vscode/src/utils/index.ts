import {
  DEFAULT_APP_FILE,
  FENCE_CLOSE,
  FENCE_OPEN,
  HONO_REQUEST,
  RAW_FLAGS,
} from '../constants/index.js'
import { read } from '../guard/index.js'
import { JsonOutputSchema, JsonSchema } from '../schema/index.js'
// The pure half of Honoman: text in, values out. Finding the `hono request` blocks of a
// Markdown document, reading and writing the command of one, and reading what the command
// printed.
import type { Block, Form, Output, Pair, StructuredOutput } from '../types/index.js'

// The patterns of this module, each made once.
const LINE_BREAK = /\r?\n/u

const WHITESPACE = /\s/u

/** A path that reads the same to a shell with no quotes around it. */
const PLAIN_PATH = /^[\w/.:{}%-]+$/u

/** The start of a command, which `-J` goes right after. */
const COMMAND_START = /^(?<command>\s*hono\s+request)\b/u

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

/**
 * Whether a fence the Markdown preview draws is a `hono request` block: the same question
 * `findHonoRequestBlocks` asks of the lines of the document, so that the editor and the
 * preview agree. `markup` is the fence itself and `info` what follows it.
 */
export function isRequestFence(markup: string, info: string, content: string) {
  return FENCE_OPEN.test(`${markup}${info}`) && HONO_REQUEST.test(content)
}

/**
 * Finds every `hono request` block of a Markdown document, top to bottom.
 *
 * Only a fence at the start of a line counts, which is also what the Markdown preview of
 * VS Code is asked to match.
 */
export function findHonoRequestBlocks(text: string): readonly Block[] {
  const lines = text.split(LINE_BREAK)
  const blocks: Block[] = []
  let index = 0
  while (index < lines.length) {
    if (isFenceOpen(lines[index])) {
      const line = index
      const end = findClose(lines, line + 1)
      const code = lines.slice(line + 1, end).join('\n')
      if (HONO_REQUEST.test(code)) {
        blocks.push({ line, end, code })
      }
      index = end
    }
    index += 1
  }
  return blocks
}

/** Makes the output of a command ready to show. JSON is pretty-printed. */
export function parseOutput(output: string): Output {
  const text = output.trim()
  const value = read(JsonSchema, text)
  return value === undefined
    ? { lang: 'text', body: text }
    : { lang: 'json', body: JSON.stringify(value, null, 2) }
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
 *
 * `statusTexts` names a status (`404` is `Not Found`): the caller has the list of its
 * platform, which is not this module's to reach for.
 */
export function parseJsonOutput(
  output: string,
  statusTexts: { readonly [status: number]: string | undefined },
): StructuredOutput | undefined {
  const parsed = read(JsonOutputSchema, output)
  return (
    parsed && {
      status: parsed.status,
      statusText: statusTexts[parsed.status] ?? '',
      headers: parsed.headers,
      ...parseBody(parsed.body),
    }
  )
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
    } else if (WHITESPACE.test(char)) {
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
  const value = read(JsonSchema, text)
  return value === undefined ? text : JSON.stringify(value, null, 2)
}

function compactJson(text: string) {
  const value = read(JsonSchema, text)
  return value === undefined ? text : JSON.stringify(value)
}

/** Splits what `-P` takes into the path and its query. */
export function splitPath(text: string): {
  readonly path: string
  readonly query: readonly Pair[]
} {
  const start = text.indexOf('?')
  if (start === -1) return { path: text, query: [] }
  return { path: text.slice(0, start), query: [...new URLSearchParams(text.slice(start + 1))] }
}

/** Writes a path and its query as what `-P` takes. */
export function joinPath(path: string, query: readonly Pair[]) {
  if (query.length === 0) return path
  const search = query
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')
  return `${path}?${search}`
}

/** Reads what `-H` takes, `Name: value`. */
function splitHeader(text: string): Pair {
  const colon = text.indexOf(':')
  return colon === -1
    ? [text.trim(), '']
    : [text.slice(0, colon).trim(), text.slice(colon + 1).trim()]
}

/** Reads a `hono request` command into the values of a request form. */
export function parseCommand(code: string): Form {
  // The first two arguments are `hono` and `request`.
  const tokens = tokenize(code.trim()).slice(2)
  const headers: Pair[] = []
  let method = 'GET'
  let target = '/'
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
      target = value ?? '/'
      index += 1
    } else if (token === '-H' || token === '--header') {
      headers.push(splitHeader(value ?? ''))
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
    ...splitPath(target),
    headers,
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
  const target = joinPath(form.path, form.query)
  const first = [
    'hono request',
    ...(form.json ? ['-J'] : []),
    ...(form.method !== '' && form.method !== 'GET' ? [`-X ${form.method}`] : []),
    `-P ${PLAIN_PATH.test(target) ? target : shellQuote(target)}`,
  ].join(' ')
  const body = form.body.trim()
  const rest = [
    ...form.headers
      .filter(([key]) => key !== '')
      .map(([key, value]) => `-H ${shellQuote(`${key}: ${value}`.trim())}`),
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
  return code.replace(COMMAND_START, '$<command> -J')
}

/**
 * Where the code of a block is in a Markdown document, for an edit that replaces it: from
 * the start of `startLine` to `endColumn` of `endLine`. Lines are 0-based.
 *
 * The block is found by its code, not by its line: a line number goes stale while a request
 * is on its way and the file is edited. `undefined` when no block has this code any more.
 */
export function codeRange(
  text: string,
  code: string,
):
  | { readonly startLine: number; readonly endLine: number; readonly endColumn: number }
  | undefined {
  const block = findHonoRequestBlocks(text).find((found) => found.code === code)
  if (!block) return undefined
  const endLine = block.end - 1
  return {
    startLine: block.line + 1,
    endLine,
    endColumn: text.split(LINE_BREAK)[endLine]?.length ?? 0,
  }
}

/**
 * What a run printed, read. `structured` says the command was run with `-J`: output that is
 * not what `-J` prints (a build error) is shown as it is.
 */
export function readOutput(
  output: string,
  structured: boolean,
  statusTexts: { readonly [status: number]: string | undefined },
): Output | StructuredOutput {
  return (structured ? parseJsonOutput(output, statusTexts) : undefined) ?? parseOutput(output)
}

/**
 * The ▶ Send / ✎ Edit links the Markdown preview draws above a block.
 *
 * `base` is where a link leads back to (`vscode://<extension id>`), `token` what tells a
 * link of this session from any other, and `doc` the URI of the document as base64url.
 */
export function previewLinks(base: string, token: string, doc: string, line: number) {
  const link = (action: 'send' | 'edit', label: string) => {
    const href = `${base}/${action}?token=${token}&line=${line}&doc=${doc}`.replaceAll('&', '&amp;')
    return `<a href="${href}" style="margin-right: 1em; font-size: 0.85em; text-decoration: none;">${label}</a>`
  }
  return `<div class="honoman">${link('send', '▶ Send')}${link('edit', '✎ Edit')}</div>\n`
}

/** The HTML of the panel: `html` with its script and the nonce that lets it run filled in. */
export function panelPage(html: string, nonce: string, script: string) {
  return html.replaceAll('{{nonce}}', nonce).replaceAll('{{webview}}', script)
}

/** The title of the panel for the block at `line` (0-based) of the file `name`. */
export function panelTitle(name: string, line: number) {
  return `Honoman: ${name}:${line + 1}`
}

/**
 * What the panel shows in place of the response of a run that was stopped: by Cancel, or by
 * `honoman.timeout`, which is `seconds`.
 */
export function stoppedBody(reason: 'cancel' | 'timeout', seconds: number) {
  return reason === 'cancel'
    ? 'Cancelled.'
    : `No response after ${seconds} s, so the command was stopped. The setting honoman.timeout says how long to wait (0 is for ever).`
}
