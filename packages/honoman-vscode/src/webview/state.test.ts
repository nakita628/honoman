import { describe, expect, it } from 'vite-plus/test'

import type { Form } from '../types/index.js'
import type { Action, State } from './state.js'
import {
  filled,
  formatJson,
  headersOf,
  initialState,
  jsonKeys,
  jsonBodyOf,
  reduce,
  requestCounts,
  responseCounts,
  shownBody,
  statusClass,
  statusLine,
  statusOf,
  toForm,
} from './state.js'

const form: Form = {
  method: 'POST',
  path: '/api/todos',
  query: [['page', '2']],
  headers: [['Content-Type', 'application/json']],
  body: '{"title":"Try Honoman"}',
  file: 'src/index.ts',
  json: true,
}

function after(...actions: readonly Action[]): State {
  return actions.reduce((state, action) => reduce(state, action), initialState)
}

describe('filled', () => {
  it('is the rows that have a key, trimmed', () => {
    expect(
      filled([
        [' a ', ' 1 '],
        ['', 'no key'],
        ['b', ''],
        ['', ''],
      ]),
    ).toStrictEqual([
      ['a', '1'],
      ['b', ''],
    ])
  })
})

describe('reduce', () => {
  it('loads a form, with an empty row at the end of each table', () => {
    expect(after({ type: 'load', form })).toStrictEqual({
      ...initialState,
      loaded: form,
      method: 'POST',
      path: '/api/todos',
      query: [
        ['page', '2'],
        ['', ''],
      ],
      headers: [
        ['Content-Type', 'application/json'],
        ['', ''],
      ],
      file: 'src/index.ts',
      json: true,
      hasBody: true,
      tab: 'body',
    })
  })

  it('opens Query for a form with a query and no body, Headers otherwise', () => {
    expect(after({ type: 'load', form: { ...form, body: ' ' } }).tab).toBe('query')
    expect(after({ type: 'load', form: { ...form, body: '', query: [] } }).tab).toBe('headers')
  })

  it('adds a row when the last one is typed in', () => {
    const typed = after({ type: 'cell', table: 'headers', index: 0, column: 0, text: 'A' })
    expect(typed.headers).toStrictEqual([
      ['A', ''],
      ['', ''],
    ])
    expect(
      reduce(typed, { type: 'cell', table: 'headers', index: 0, column: 1, text: '1' }).headers,
    ).toStrictEqual([
      ['A', '1'],
      ['', ''],
    ])
  })

  it('removes a row, and keeps an empty one', () => {
    const loaded = after({ type: 'load', form })
    expect(reduce(loaded, { type: 'remove', table: 'query', index: 0 }).query).toStrictEqual([
      ['', ''],
    ])
  })

  it('moves a query typed into Path to the Query table', () => {
    const moved = after(
      { type: 'load', form },
      { type: 'field', name: 'path', value: '/api/items?q=a%20b' },
      { type: 'moveQuery' },
    )
    expect(moved.path).toBe('/api/items')
    expect(moved.query).toStrictEqual([
      ['page', '2'],
      ['q', 'a b'],
      ['', ''],
    ])
  })

  it('clears the error of the Body when the Body is edited', () => {
    const failed = after({ type: 'bodyError', message: 'Not valid JSON' })
    expect(reduce(failed, { type: 'body', filled: true })).toStrictEqual({
      ...initialState,
      hasBody: true,
    })
  })

  it('opens the body of a new result', () => {
    const result = { response: { lang: 'text', body: 'ok' }, time: 3 } as const
    const shown = after({ type: 'responseTab', tab: 'headers' }, { type: 'result', result })
    expect(shown).toStrictEqual({ ...initialState, result, responseTab: 'body' })
  })

  it('is the same state for an action that changes nothing', () => {
    const state = after({ type: 'load', form })
    expect(reduce(state, { type: 'body', filled: true })).toBe(state)
    expect(reduce(state, { type: 'busy', busy: false })).toBe(state)
    expect(reduce(state, { type: 'tab', tab: 'body' })).toBe(state)
    expect(reduce(state, { type: 'responseTab', tab: 'body' })).toBe(state)
    expect(reduce(state, { type: 'moveQuery' })).toBe(state)
  })
})

describe('toForm', () => {
  it('is the form that was loaded, with the text of the Body', () => {
    expect(toForm(after({ type: 'load', form }), form.body)).toStrictEqual(form)
  })

  it('takes a query still in Path, drops empty rows and falls back to /', () => {
    const state = after(
      { type: 'field', name: 'path', value: ' ?a=1' },
      { type: 'cell', table: 'headers', index: 0, column: 0, text: ' X-A ' },
      { type: 'cell', table: 'headers', index: 0, column: 1, text: ' 1 ' },
      { type: 'cell', table: 'headers', index: 1, column: 1, text: 'no key' },
      { type: 'field', name: 'file', value: ' app.ts ' },
    )
    expect(toForm(state, '')).toStrictEqual({
      method: 'GET',
      path: '/',
      query: [['a', '1']],
      headers: [['X-A', '1']],
      body: '',
      file: 'app.ts',
      json: false,
    })
  })
})

describe('requestCounts', () => {
  it('counts the rows of a table that have a key, and marks a Body that has text', () => {
    const { query, headers, hasBody } = after({ type: 'load', form })
    expect(requestCounts(query, headers, hasBody)).toStrictEqual({
      query: '(1)',
      headers: '(1)',
      body: '●',
      app: '',
    })
  })

  it('is empty for nothing', () => {
    const { query, headers, hasBody } = initialState
    expect(requestCounts(query, headers, hasBody)).toStrictEqual({
      query: '',
      headers: '',
      body: '',
      app: '',
    })
  })
})

describe('the result', () => {
  const plain = { response: { lang: 'text', body: 'ok' }, time: 3 } as const
  const structured = {
    response: {
      lang: 'json',
      body: '{}',
      status: 201,
      statusText: 'Created',
      headers: { 'x-a': '1', 'x-b': '2' },
    },
    time: 3,
  } as const

  it('has the status and the headers `-J` gave', () => {
    expect(statusOf(structured)).toBe(201)
    expect(headersOf(structured)).toStrictEqual([
      ['x-a', '1'],
      ['x-b', '2'],
    ])
    expect(responseCounts(structured)).toStrictEqual({ body: '', headers: '(2)' })
    expect(statusLine(structured)).toBe('201 Created')
  })

  it('has neither without `-J`, or without a result', () => {
    expect(statusOf(plain)).toBeUndefined()
    expect(headersOf(plain)).toStrictEqual([])
    expect(statusOf(undefined)).toBeUndefined()
    expect(headersOf(undefined)).toStrictEqual([])
    expect(responseCounts(undefined)).toStrictEqual({ body: '', headers: '' })
    expect(statusLine(plain)).toBeUndefined()
    expect(statusLine(undefined)).toBeUndefined()
  })
})

describe('jsonBodyOf', () => {
  it('is the body of a JSON response, and nothing otherwise', () => {
    expect(jsonBodyOf({ response: { lang: 'json', body: '{}' }, time: 1 })).toBe('{}')
    expect(jsonBodyOf({ response: { lang: 'text', body: '{}' }, time: 1 })).toBeUndefined()
    expect(jsonBodyOf(undefined)).toBeUndefined()
  })
})

describe('shownBody', () => {
  it('says so when there is no body', () => {
    expect(shownBody('')).toBe('(no body)')
    expect(shownBody('ok')).toBe('ok')
  })
})

describe('statusClass', () => {
  it('is ok below 300, warn below 500 and err from there', () => {
    expect(statusClass(204)).toBe('status ok')
    expect(statusClass(302)).toBe('status warn')
    expect(statusClass(404)).toBe('status warn')
    expect(statusClass(500)).toBe('status err')
  })
})

describe('formatJson', () => {
  it('pretty-prints a JSON text', () => {
    expect(formatJson('{"a":[1]}')).toStrictEqual({ text: '{\n  "a": [\n    1\n  ]\n}' })
  })

  it('says why a text is not JSON', () => {
    expect(formatJson('')).toStrictEqual({ error: 'Not valid JSON: Unexpected end of JSON input' })
  })
})

describe('statusLine', () => {
  it('is the status alone when it has no name', () => {
    const response = { lang: 'text', body: '', status: 299, statusText: '', headers: {} } as const
    expect(statusLine({ response, time: 1 })).toBe('299')
  })
})

describe('jsonKeys', () => {
  it('is every property name, however deep, each once', () => {
    expect(jsonKeys('{"id":1,"tags":[{"name":"a","id":2}],"meta":{"page":1}}')).toStrictEqual([
      'id',
      'tags',
      'meta',
      'name',
      'page',
    ])
  })

  it('is empty for a text that is not JSON, and for JSON that has no object', () => {
    expect(jsonKeys('<html>')).toStrictEqual([])
    expect(jsonKeys('[1, "a", null]')).toStrictEqual([])
  })
})
