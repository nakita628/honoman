import { describe, expect, it } from 'vite-plus/test'

import { toHostMessage, toPanelMessage } from './index.js'

const form = {
  method: 'GET',
  path: '/',
  query: [['a', '1']],
  headers: [],
  body: '',
  file: 'src/index.ts',
  json: false,
}

describe('toPanelMessage', () => {
  it('reads a load, a busy and a result message', () => {
    expect(toPanelMessage({ type: 'load', form })).toStrictEqual({ type: 'load', form })
    expect(toPanelMessage({ type: 'busy', busy: true })).toStrictEqual({ type: 'busy', busy: true })
    const result = {
      response: { lang: 'json', body: '{}', status: 200, headers: { 'x-a': '1' } },
      time: 3,
    }
    expect(toPanelMessage({ type: 'result', result })).toStrictEqual({ type: 'result', result })
  })

  it('reads a result without a status, and no result', () => {
    const result = { response: { lang: 'text', body: 'ok' }, time: 3 }
    expect(toPanelMessage({ type: 'result', result })).toStrictEqual({ type: 'result', result })
    expect(toPanelMessage({ type: 'result' })).toStrictEqual({ type: 'result', result: undefined })
  })

  it('is undefined for anything else', () => {
    expect(toPanelMessage(undefined)).toBeUndefined()
    expect(toPanelMessage({ type: 'send', form })).toBeUndefined()
    expect(toPanelMessage({ type: 'load', form: { ...form, query: [['a']] } })).toBeUndefined()
    expect(toPanelMessage({ type: 'load', form: { ...form, headers: 'A: 1' } })).toBeUndefined()
  })
})

describe('toHostMessage', () => {
  it('reads a ready, a copy and a send message', () => {
    expect(toHostMessage({ type: 'ready' })).toStrictEqual({ type: 'ready' })
    expect(toHostMessage({ type: 'copy', text: 'a' })).toStrictEqual({ type: 'copy', text: 'a' })
    expect(toHostMessage({ type: 'send', form })).toStrictEqual({ type: 'send', form })
  })

  it('is undefined for anything else', () => {
    expect(toHostMessage('ready')).toBeUndefined()
    expect(toHostMessage({ type: 'copy' })).toBeUndefined()
    expect(toHostMessage({ type: 'send', form: { ...form, json: 'yes' } })).toBeUndefined()
    expect(toHostMessage({ type: 'load', form })).toBeUndefined()
  })
})
