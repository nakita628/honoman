import { describe, expect, it } from 'vite-plus/test'

import type { Form } from '../types/index.js'
import {
  buildCommand,
  findHonoRequestBlocks,
  isRequestFence,
  joinPath,
  parseCommand,
  parseJsonOutput,
  parseOutput,
  splitPath,
  toJsonCommand,
  tokenize,
} from './index.js'

describe('findHonoRequestBlocks', () => {
  it('finds bash, sh and shell blocks that start with hono request', () => {
    const text = [
      '# API',
      '',
      '```bash',
      'hono request -P /a src/index.ts',
      '```',
      '',
      '```sh',
      'hono request \\',
      '  -P /b \\',
      '  src/index.ts',
      '```',
      '```shell',
      '  hono  request -P /c src/index.ts',
      '```',
    ].join('\n')
    expect(findHonoRequestBlocks(text)).toStrictEqual([
      { line: 2, end: 4, code: 'hono request -P /a src/index.ts' },
      { line: 6, end: 10, code: 'hono request \\\n  -P /b \\\n  src/index.ts' },
      { line: 11, end: 13, code: '  hono  request -P /c src/index.ts' },
    ])
  })

  it('leaves out other languages, other commands and indented fences', () => {
    const text = [
      '```ts',
      'hono request -P /a src/index.ts',
      '```',
      '```bash',
      'pnpm install',
      '```',
      '```bash',
      'hono requests',
      '```',
      '- item',
      '  ```bash',
      '  hono request -P /b src/index.ts',
      '  ```',
    ].join('\n')
    expect(findHonoRequestBlocks(text)).toStrictEqual([])
  })

  it('reads CRLF documents', () => {
    const text = '```bash\r\nhono request src/index.ts\r\n```\r\n'
    expect(findHonoRequestBlocks(text)).toStrictEqual([
      { line: 0, end: 2, code: 'hono request src/index.ts' },
    ])
  })

  it('ends an unclosed block at the end of the document', () => {
    expect(findHonoRequestBlocks('```bash\nhono request src/index.ts')).toStrictEqual([
      { line: 0, end: 2, code: 'hono request src/index.ts' },
    ])
  })
})

describe('isRequestFence', () => {
  it('is a bash, sh or shell fence that starts with hono request', () => {
    expect(isRequestFence('```', 'bash', 'hono request -P /a src/index.ts\n')).toBe(true)
    expect(isRequestFence('```', 'sh  ', '  hono  request -P /a\n')).toBe(true)
    expect(isRequestFence('```', 'shell', 'hono request\n')).toBe(true)
  })

  it('is not another language, another command or another fence', () => {
    expect(isRequestFence('```', 'ts', 'hono request -P /a\n')).toBe(false)
    expect(isRequestFence('```', 'bash', 'curl localhost\n')).toBe(false)
    expect(isRequestFence('~~~', 'bash', 'hono request -P /a\n')).toBe(false)
    expect(isRequestFence('````', 'bash', 'hono request -P /a\n')).toBe(false)
  })
})

describe('splitPath', () => {
  it('has no query for a path without one', () => {
    expect(splitPath('/api/todos')).toStrictEqual({ path: '/api/todos', query: [] })
  })

  it('reads the query, decoded', () => {
    expect(splitPath('/api/todos?completed=true&q=a%20b&q=c+d')).toStrictEqual({
      path: '/api/todos',
      query: [
        ['completed', 'true'],
        ['q', 'a b'],
        ['q', 'c d'],
      ],
    })
  })

  it('drops a question mark nothing follows', () => {
    expect(splitPath('/api/todos?')).toStrictEqual({ path: '/api/todos', query: [] })
  })
})

describe('joinPath', () => {
  it('is the path when there is no query', () => {
    expect(joinPath('/api/todos', [])).toBe('/api/todos')
  })

  it('writes the query, encoded', () => {
    expect(
      joinPath('/api/todos', [
        ['q', 'a b'],
        ['x&y', '1=2'],
      ]),
    ).toBe('/api/todos?q=a%20b&x%26y=1%3D2')
  })
})

describe('parseOutput', () => {
  it('pretty-prints JSON', () => {
    expect(parseOutput('{"id":"1","tags":["a"]}\n')).toStrictEqual({
      lang: 'json',
      body: '{\n  "id": "1",\n  "tags": [\n    "a"\n  ]\n}',
    })
  })

  it('trims anything else', () => {
    expect(parseOutput('  Honoman example\n')).toStrictEqual({
      lang: 'text',
      body: 'Honoman example',
    })
  })

  it('is empty text for no output', () => {
    expect(parseOutput('')).toStrictEqual({ lang: 'text', body: '' })
  })
})

describe('parseJsonOutput', () => {
  it('reads a JSON body', () => {
    const output = JSON.stringify({
      status: 200,
      body: { id: '1' },
      headers: { 'content-type': 'application/json' },
    })
    expect(parseJsonOutput(output)).toStrictEqual({
      status: 200,
      headers: { 'content-type': 'application/json' },
      lang: 'json',
      body: '{\n  "id": "1"\n}',
    })
  })

  it('reads a text body', () => {
    const output = JSON.stringify({
      status: 200,
      body: 'Honoman example',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
    })
    expect(parseJsonOutput(output)).toStrictEqual({
      status: 200,
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      lang: 'text',
      body: 'Honoman example',
    })
  })

  it('pretty-prints a string body that is JSON', () => {
    const output = JSON.stringify({ status: 200, body: '{"ok":true}', headers: {} })
    expect(parseJsonOutput(output)).toStrictEqual({
      status: 200,
      headers: {},
      lang: 'json',
      body: '{\n  "ok": true\n}',
    })
  })

  it('reads an empty body', () => {
    expect(parseJsonOutput('{"status":204,"body":"","headers":{}}')).toStrictEqual({
      status: 204,
      headers: {},
      lang: 'text',
      body: '',
    })
    expect(parseJsonOutput('{"status":204,"body":null,"headers":{}}')).toStrictEqual({
      status: 204,
      headers: {},
      lang: 'text',
      body: '',
    })
  })

  it('is undefined for output of another shape', () => {
    expect(parseJsonOutput('Error: Entry file src/nope.ts does not exist')).toBeUndefined()
    expect(parseJsonOutput('[1, 2]')).toBeUndefined()
    expect(parseJsonOutput('null')).toBeUndefined()
    expect(parseJsonOutput('{"status":"200","headers":{}}')).toBeUndefined()
    expect(parseJsonOutput('{"status":200}')).toBeUndefined()
    expect(parseJsonOutput('{"id":"1","title":"a todo, not a response"}')).toBeUndefined()
  })
})

describe('tokenize', () => {
  it('splits on whitespace', () => {
    expect(tokenize('hono request  -P /a\tsrc/index.ts')).toStrictEqual([
      'hono',
      'request',
      '-P',
      '/a',
      'src/index.ts',
    ])
  })

  it('reads single quotes, double quotes and escapes', () => {
    expect(tokenize(String.raw`-d '{"a": "b c"}' -H "X-Quote: \"q\"" a\ b ''`)).toStrictEqual([
      '-d',
      '{"a": "b c"}',
      '-H',
      'X-Quote: "q"',
      'a b',
      '',
    ])
  })

  it("reads the '\\'' a single quote is written as", () => {
    expect(tokenize(String.raw`-d 'it'\''s'`)).toStrictEqual(['-d', "it's"])
  })

  it('joins continued lines', () => {
    expect(tokenize('hono request \\\n  -P /a \\\n  src/index.ts')).toStrictEqual([
      'hono',
      'request',
      '-P',
      '/a',
      'src/index.ts',
    ])
  })
})

describe('parseCommand', () => {
  it('reads the defaults', () => {
    expect(parseCommand('hono request src/index.ts')).toStrictEqual({
      method: 'GET',
      path: '/',
      query: [],
      headers: [],
      body: '',
      file: 'src/index.ts',
      json: false,
    })
  })

  it('reads short options', () => {
    const code = [
      'hono request -J -X post -P /api/todos \\',
      "  -H 'Content-Type: application/json' \\",
      "  -H 'Accept: application/json' \\",
      `  -d '{"title":"Try Honoman"}' \\`,
      '  src/index.ts',
    ].join('\n')
    expect(parseCommand(code)).toStrictEqual({
      method: 'POST',
      path: '/api/todos',
      query: [],
      headers: [
        ['Content-Type', 'application/json'],
        ['Accept', 'application/json'],
      ],
      body: '{\n  "title": "Try Honoman"\n}',
      file: 'src/index.ts',
      json: true,
    })
  })

  it('reads long options', () => {
    const code =
      "hono request --json --method PATCH --path '/a?b=1' --header 'X-A: 1' --data 'plain' app.ts"
    expect(parseCommand(code)).toStrictEqual({
      method: 'PATCH',
      path: '/a',
      query: [['b', '1']],
      headers: [['X-A', '1']],
      body: 'plain',
      file: 'app.ts',
      json: true,
    })
  })

  it('reads a header without a value or with a colon in it', () => {
    expect(
      parseCommand("hono request -H 'X-Empty' -H 'X-Time: 10:30' src/index.ts").headers,
    ).toStrictEqual([
      ['X-Empty', ''],
      ['X-Time', '10:30'],
    ])
  })

  it('has no file when the command names none', () => {
    expect(parseCommand('hono request -P /a')).toStrictEqual({
      method: 'GET',
      path: '/a',
      query: [],
      headers: [],
      body: '',
      file: '',
      json: false,
    })
  })
})

describe('buildCommand', () => {
  it('writes a request without headers or body on one line', () => {
    expect(
      buildCommand({
        method: 'GET',
        path: '/api/todos',
        query: [],
        headers: [],
        body: '',
        file: 'src/index.ts',
        json: false,
      }),
    ).toBe('hono request -P /api/todos src/index.ts')
  })

  it('writes one option per line otherwise, with the body compacted', () => {
    expect(
      buildCommand({
        method: 'POST',
        path: '/api/todos',
        query: [],
        headers: [
          ['Content-Type', 'application/json'],
          ['', ''],
          ['Accept', 'application/json'],
        ],
        body: '{\n  "title": "Try Honoman"\n}\n',
        file: 'src/index.ts',
        json: true,
      }),
    ).toBe(
      [
        'hono request -J -X POST -P /api/todos \\',
        "  -H 'Content-Type: application/json' \\",
        "  -H 'Accept: application/json' \\",
        `  -d '{"title":"Try Honoman"}' \\`,
        '  src/index.ts',
      ].join('\n'),
    )
  })

  it('quotes a path the shell would read otherwise', () => {
    expect(
      buildCommand({
        method: 'GET',
        path: '/api/todos',
        query: [
          ['completed', 'true'],
          ['q', 'a b'],
        ],
        headers: [],
        body: '',
        file: 'src/index.ts',
        json: false,
      }),
    ).toBe("hono request -P '/api/todos?completed=true&q=a%20b' src/index.ts")
  })

  it('leaves a path with a parameter unquoted', () => {
    expect(
      buildCommand({
        method: 'DELETE',
        path: '/api/todos/:id',
        query: [],
        headers: [],
        body: '',
        file: 'src/index.ts',
        json: false,
      }),
    ).toBe('hono request -X DELETE -P /api/todos/:id src/index.ts')
  })

  it('escapes a single quote in a body that is not JSON', () => {
    expect(
      buildCommand({
        method: 'POST',
        path: '/',
        query: [],
        headers: [],
        body: "it's",
        file: 'src/index.ts',
        json: false,
      }),
    ).toBe(['hono request -X POST -P / \\', "  -d 'it'\\''s' \\", '  src/index.ts'].join('\n'))
  })

  it('falls back to the default app file', () => {
    expect(
      buildCommand({
        method: 'GET',
        path: '/',
        query: [],
        headers: [],
        body: '',
        file: '',
        json: false,
      }),
    ).toBe('hono request -P / src/api/index.ts')
  })
})

describe('buildCommand and parseCommand', () => {
  const forms: readonly Form[] = [
    {
      method: 'GET',
      path: '/',
      query: [],
      headers: [],
      body: '',
      file: 'src/index.ts',
      json: false,
    },
    {
      method: 'GET',
      path: '/api/todos',
      query: [
        ['completed', 'true'],
        ['title', 'a b'],
      ],
      headers: [['Accept', 'application/json']],
      body: '',
      file: 'src/api/index.ts',
      json: true,
    },
    {
      method: 'POST',
      path: '/api/todos',
      query: [],
      headers: [
        ['Content-Type', 'application/json'],
        ['Authorization', 'Bearer a.b-c'],
      ],
      body: '{\n  "title": "it\'s \\"quoted\\"",\n  "tags": [\n    "a",\n    "b"\n  ]\n}',
      file: 'src/index.ts',
      json: false,
    },
    {
      method: 'PUT',
      path: '/text',
      query: [],
      headers: [['Content-Type', 'text/plain']],
      body: 'two words, $HOME and `backticks`',
      file: 'app.tsx',
      json: false,
    },
  ]

  it.each(forms)('round-trips $method $path', (form) => {
    expect(parseCommand(buildCommand(form))).toStrictEqual(form)
  })

  it('keeps a command it built when it is parsed and built again', () => {
    const code = [
      'hono request -X POST -P /api/todos \\',
      "  -H 'Content-Type: application/json' \\",
      `  -d '{"title":"Try Honoman"}' \\`,
      '  src/index.ts',
    ].join('\n')
    expect(buildCommand(parseCommand(code))).toBe(code)
  })
})

describe('toJsonCommand', () => {
  it('adds -J after hono request', () => {
    expect(toJsonCommand('hono request -P /a src/index.ts')).toBe(
      'hono request -J -P /a src/index.ts',
    )
    expect(toJsonCommand('hono request \\\n  -P /a \\\n  src/index.ts')).toBe(
      'hono request -J \\\n  -P /a \\\n  src/index.ts',
    )
  })

  it('returns a command that has -J or --json as it is', () => {
    expect(toJsonCommand('hono request -J -P /a src/index.ts')).toBe(
      'hono request -J -P /a src/index.ts',
    )
    expect(toJsonCommand('hono request --json src/index.ts')).toBe(
      'hono request --json src/index.ts',
    )
  })

  it.each([
    '-i',
    '--include',
    '-I',
    '--head',
    '-o out.json',
    '--output out.json',
    '-O',
    '--remote-name',
    '-w',
    '--watch',
  ])('is undefined with %s', (flag) => {
    expect(toJsonCommand(`hono request ${flag} -P /a src/index.ts`)).toBeUndefined()
  })

  it('does not take a header that reads like a flag for one', () => {
    expect(toJsonCommand("hono request -H 'X-Flag: -i' src/index.ts")).toBe(
      "hono request -J -H 'X-Flag: -i' src/index.ts",
    )
  })
})
