import { describe, expect, it } from 'vite-plus/test'

import type { Form } from '../types/index.js'
import type { Action, State } from './state.js'
import { filled, initialState, reduce, toForm } from './state.js'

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
    const typed = after({ type: 'row', table: 'headers', index: 0, pair: ['A', ''] })
    expect(typed.headers).toStrictEqual([
      ['A', ''],
      ['', ''],
    ])
    expect(
      reduce(typed, { type: 'row', table: 'headers', index: 0, pair: ['Ab', ''] }).headers,
    ).toStrictEqual([
      ['Ab', ''],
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
      { type: 'row', table: 'headers', index: 0, pair: [' X-A ', ' 1 '] },
      { type: 'row', table: 'headers', index: 1, pair: ['', 'no key'] },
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
