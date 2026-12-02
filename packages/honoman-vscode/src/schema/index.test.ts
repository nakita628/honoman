import { getDescription, getExamples, getTitle } from 'valibot'
import { describe, expect, it } from 'vite-plus/test'

import { read } from '../guard/index.js'
import {
  FormSchema,
  HostMessageSchema,
  JsonOutputSchema,
  JsonSchema,
  OutputSchema,
  PairSchema,
  PanelMessageSchema,
  PreviewLinkSchema,
  RunResultSchema,
  StructuredOutputSchema,
} from './index.js'

const form = {
  method: 'GET',
  path: '/',
  query: [['a', '1']],
  headers: [],
  body: '',
  file: 'src/index.ts',
  json: false,
}

describe('JsonSchema', () => {
  it('reads a JSON text into its value', () => {
    expect(read(JsonSchema, '{"a":[1,null]}')).toStrictEqual({ a: [1, null] })
    expect(read(JsonSchema, 'null')).toBeNull()
  })

  it('is undefined for a text that is not JSON', () => {
    expect(read(JsonSchema, '')).toBeUndefined()
    expect(read(JsonSchema, '{a}')).toBeUndefined()
  })
})

describe('PanelMessageSchema', () => {
  it('reads a load, a busy and a result message', () => {
    expect(read(PanelMessageSchema, { type: 'load', form })).toStrictEqual({ type: 'load', form })
    expect(read(PanelMessageSchema, { type: 'busy', busy: true })).toStrictEqual({
      type: 'busy',
      busy: true,
    })
    const result = {
      response: {
        lang: 'json',
        body: '{}',
        status: 200,
        statusText: 'OK',
        headers: { 'x-a': '1' },
      },
      time: 3,
    }
    expect(read(PanelMessageSchema, { type: 'result', result })).toStrictEqual({
      type: 'result',
      result,
    })
  })

  it('reads a result without a status, and no result', () => {
    const result = { response: { lang: 'text', body: 'ok' }, time: 3 }
    expect(read(PanelMessageSchema, { type: 'result', result })).toStrictEqual({
      type: 'result',
      result,
    })
    expect(read(PanelMessageSchema, { type: 'result' })).toStrictEqual({ type: 'result' })
  })

  it('is undefined for anything else', () => {
    expect(read(PanelMessageSchema, undefined)).toBeUndefined()
    expect(read(PanelMessageSchema, { type: 'send', form })).toBeUndefined()
    expect(read(PanelMessageSchema, { type: 'busy', busy: 1 })).toBeUndefined()
    expect(
      read(PanelMessageSchema, { type: 'load', form: { ...form, query: [['a']] } }),
    ).toBeUndefined()
    expect(
      read(PanelMessageSchema, { type: 'load', form: { ...form, headers: 'A: 1' } }),
    ).toBeUndefined()
  })
})

describe('HostMessageSchema', () => {
  it('reads a ready, a copy and a send message', () => {
    expect(read(HostMessageSchema, { type: 'ready' })).toStrictEqual({ type: 'ready' })
    expect(read(HostMessageSchema, { type: 'copy', text: 'a' })).toStrictEqual({
      type: 'copy',
      text: 'a',
    })
    expect(read(HostMessageSchema, { type: 'send', form })).toStrictEqual({ type: 'send', form })
  })

  it('is undefined for anything else', () => {
    expect(read(HostMessageSchema, 'ready')).toBeUndefined()
    expect(read(HostMessageSchema, { type: 'copy' })).toBeUndefined()
    expect(
      read(HostMessageSchema, { type: 'send', form: { ...form, json: 'yes' } }),
    ).toBeUndefined()
    expect(read(HostMessageSchema, { type: 'load', form })).toBeUndefined()
  })
})

describe('PreviewLinkSchema', () => {
  it('reads the query of a link, the line as a number', () => {
    expect(read(PreviewLinkSchema, { token: 'abc', line: '12', doc: 'ZmlsZQ' })).toStrictEqual({
      token: 'abc',
      line: 12,
      doc: 'ZmlsZQ',
    })
  })

  it('is undefined without a line, with a line that is not one, or without a document', () => {
    expect(read(PreviewLinkSchema, { token: 'abc', doc: 'ZmlsZQ' })).toBeUndefined()
    expect(read(PreviewLinkSchema, { token: 'abc', line: '', doc: 'ZmlsZQ' })).toBeUndefined()
    expect(read(PreviewLinkSchema, { token: 'abc', line: '1.5', doc: 'ZmlsZQ' })).toBeUndefined()
    expect(read(PreviewLinkSchema, { token: 'abc', line: '3', doc: '' })).toBeUndefined()
  })
})

/** The fields of an object schema that do not say what they are. */
function undescribed(entries: { readonly [key: string]: Parameters<typeof getDescription>[0] }) {
  return Object.entries(entries)
    .filter(([, field]) => getDescription(field) === undefined)
    .map(([key]) => key)
}

describe('the meta information of a schema', () => {
  const schemas = {
    FormSchema,
    HostMessageSchema,
    JsonOutputSchema,
    JsonSchema,
    OutputSchema,
    PairSchema,
    PanelMessageSchema,
    PreviewLinkSchema,
    RunResultSchema,
    StructuredOutputSchema,
  }

  it.each(Object.entries(schemas))('%s says what it is', (_name, schema) => {
    expect(getTitle(schema)).toBeTypeOf('string')
    expect(getDescription(schema)).toBeTypeOf('string')
  })

  it('has a description for every field of an object', () => {
    expect(undescribed(FormSchema.entries)).toStrictEqual([])
    expect(undescribed(OutputSchema.entries)).toStrictEqual([])
    expect(undescribed(StructuredOutputSchema.entries)).toStrictEqual([])
    expect(undescribed(RunResultSchema.entries)).toStrictEqual([])
    expect(undescribed(PreviewLinkSchema.entries)).toStrictEqual([])
  })

  it('is read with the helpers of valibot', () => {
    expect(getTitle(FormSchema)).toBe('Form')
    expect(getDescription(FormSchema.entries.path)).toBe('The request path, without its query.')
    expect(getExamples(FormSchema.entries.path)).toStrictEqual(['/api/todos'])
  })
})
