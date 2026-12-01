// The state of the panel, every way it changes and what is read from it, as values: nothing
// here touches the page, the editors or the extension.
import type { Form, Pair, PanelMessage, RunResult } from '../types/index.js'
import { splitPath } from '../utils/index.js'

export type RequestTab = 'query' | 'headers' | 'body' | 'app'

export type ResponseTab = 'body' | 'headers'

/** A key and value table of the form. */
export type Table = 'query' | 'headers'

/**
 * What the panel shows. The text of the Body is not here: its editor holds it, so that a key
 * typed there does not draw the panel again.
 */
export type State = {
  /** The form of the block as it was loaded, which the editor of the Body starts from. */
  readonly loaded: Form | undefined
  readonly method: string
  readonly path: string
  /** The last row of a table is always empty: typing in it adds the next. */
  readonly query: readonly Pair[]
  readonly headers: readonly Pair[]
  readonly file: string
  /** Whether the command in the Markdown has `-J` itself, which a rewrite keeps. */
  readonly json: boolean
  readonly hasBody: boolean
  readonly bodyError: string
  readonly tab: RequestTab
  readonly result: RunResult | undefined
  readonly responseTab: ResponseTab
  readonly busy: boolean
}

export type Action =
  | PanelMessage
  | { readonly type: 'field'; readonly name: 'method' | 'path' | 'file'; readonly value: string }
  /** A key (`column` 0) or a value (`column` 1) of a table was typed. */
  | {
      readonly type: 'cell'
      readonly table: Table
      readonly index: number
      readonly column: 0 | 1
      readonly text: string
    }
  | { readonly type: 'remove'; readonly table: Table; readonly index: number }
  /** Moves a `?a=1` typed into Path to the Query table. */
  | { readonly type: 'moveQuery' }
  /** The Body was edited. */
  | { readonly type: 'body'; readonly filled: boolean }
  | { readonly type: 'bodyError'; readonly message: string }
  | { readonly type: 'tab'; readonly tab: RequestTab }
  | { readonly type: 'responseTab'; readonly tab: ResponseTab }

const BLANK: Pair = ['', '']

export const initialState: State = {
  loaded: undefined,
  method: 'GET',
  path: '',
  query: [BLANK],
  headers: [BLANK],
  file: '',
  json: false,
  hasBody: false,
  bodyError: '',
  tab: 'query',
  result: undefined,
  responseTab: 'body',
  busy: false,
}

/** The rows of a table that have a key, trimmed. */
export function filled(rows: readonly Pair[]): readonly Pair[] {
  return rows.map(([key, value]): Pair => [key.trim(), value.trim()]).filter(([key]) => key !== '')
}

function withBlank(rows: readonly Pair[]): readonly Pair[] {
  const last = rows.at(-1)
  return last?.[0] === '' && last[1] === '' ? rows : [...rows, BLANK]
}

function setCell(
  rows: readonly Pair[],
  {
    index,
    column,
    text,
  }: { readonly index: number; readonly column: 0 | 1; readonly text: string },
): readonly Pair[] {
  const [key, value] = rows[index] ?? BLANK
  return withBlank(rows.with(index, column === 0 ? [text, value] : [key, text]))
}

function moveQuery(state: State): State {
  if (!state.path.includes('?')) return state
  const { path, query } = splitPath(state.path)
  return { ...state, path, query: withBlank([...filled(state.query), ...query]) }
}

function load(state: State, form: Form): State {
  const hasBody = form.body.trim() !== ''
  return {
    ...state,
    loaded: form,
    method: form.method,
    path: form.path,
    query: withBlank(form.query),
    headers: withBlank(form.headers),
    file: form.file,
    json: form.json,
    hasBody,
    bodyError: '',
    // Open a tab that has something in it.
    tab: hasBody ? 'body' : form.query.length > 0 ? 'query' : 'headers',
  }
}

/** The state after `action`. The same state when the action changes nothing. */
export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'load':
      return load(state, action.form)
    case 'result':
      // A new response is read from its body.
      return { ...state, result: action.result, responseTab: 'body' }
    case 'busy':
      return state.busy === action.busy ? state : { ...state, busy: action.busy }
    case 'field':
      return { ...state, [action.name]: action.value }
    case 'cell':
      return { ...state, [action.table]: setCell(state[action.table], action) }
    case 'remove':
      return {
        ...state,
        [action.table]: withBlank(state[action.table].toSpliced(action.index, 1)),
      }
    case 'moveQuery':
      return moveQuery(state)
    case 'body':
      return state.hasBody === action.filled && state.bodyError === ''
        ? state
        : { ...state, hasBody: action.filled, bodyError: '' }
    case 'bodyError':
      return { ...state, bodyError: action.message }
    case 'tab':
      return state.tab === action.tab ? state : { ...state, tab: action.tab }
    case 'responseTab':
      return state.responseTab === action.tab ? state : { ...state, responseTab: action.tab }
    default:
      return state
  }
}

/** The form the panel sends: what the state holds, and the text of the Body. */
export function toForm(state: State, body: string): Form {
  const { method, path, query, headers, file, json } = moveQuery(state)
  return {
    method,
    path: path.trim() || '/',
    query: filled(query),
    headers: filled(headers),
    body,
    file: file.trim(),
    json,
  }
}

function countOf(items: readonly unknown[]) {
  return items.length > 0 ? `(${items.length})` : ''
}

/** What a tab of the request shows beside its name: how much it holds. */
export function requestCount(state: Pick<State, 'query' | 'headers' | 'hasBody'>, tab: RequestTab) {
  if (tab === 'query') return countOf(filled(state.query))
  if (tab === 'headers') return countOf(filled(state.headers))
  return tab === 'body' && state.hasBody ? '●' : ''
}

/** The headers of a result. None when `-J` could not be read. */
export function headersOf(result: RunResult | undefined): readonly Pair[] {
  return result && 'headers' in result.response ? Object.entries(result.response.headers) : []
}

/** What a tab of the response shows beside its name. */
export function responseCount(result: RunResult | undefined, tab: ResponseTab) {
  return tab === 'headers' ? countOf(headersOf(result)) : ''
}

/** The status of a result, or `undefined` when `-J` could not be read. */
export function statusOf(result: RunResult | undefined) {
  return result && 'status' in result.response ? result.response.status : undefined
}

/** The response of a result when it is JSON, which the editor of the Body completes from. */
export function jsonBodyOf(result: RunResult | undefined) {
  return result?.response.lang === 'json' ? result.response.body : undefined
}

/** What the viewer of the response shows for a body. */
export function shownBody(body: string) {
  return body === '' ? '(no body)' : body
}

/** The class of a status: green below 300, yellow below 500, red from there. */
export function statusClass(status: number) {
  if (status < 300) return 'status ok'
  return status < 500 ? 'status warn' : 'status err'
}

/** A JSON text pretty-printed, or why it could not be. */
export function formatJson(text: string): { readonly text: string } | { readonly error: string } {
  try {
    const value: unknown = JSON.parse(text)
    return { text: JSON.stringify(value, null, 2) }
  } catch (error) {
    return { error: `Not valid JSON: ${error instanceof Error ? error.message : String(error)}` }
  }
}
