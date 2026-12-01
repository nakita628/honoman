// The state of the panel and every way it changes, as values: nothing here touches the page,
// the editors or the extension.
import type { Form, Pair, PanelMessage, RunResult } from '../types/index.js'
import { splitPath } from '../utils/index.js'

type RequestTab = 'query' | 'headers' | 'body' | 'app'

export type ResponseTab = 'body' | 'headers'

/** A key and value table of the form. */
export type Table = 'query' | 'headers'

/**
 * What the panel shows. The text of the Body is not here: its editor holds it, so that a key
 * typed there does not draw the panel again.
 */
export type State = {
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
  | { readonly type: 'row'; readonly table: Table; readonly index: number; readonly pair: Pair }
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

function moveQuery(state: State): State {
  if (!state.path.includes('?')) return state
  const { path, query } = splitPath(state.path)
  return { ...state, path, query: withBlank([...filled(state.query), ...query]) }
}

function load(state: State, form: Form): State {
  const hasBody = form.body.trim() !== ''
  return {
    ...state,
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
    case 'row':
      return {
        ...state,
        [action.table]: withBlank(state[action.table].with(action.index, action.pair)),
      }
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
