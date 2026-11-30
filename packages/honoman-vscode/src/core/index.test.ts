import path from 'node:path'

import { describe, expect, it } from 'vite-plus/test'

import { exec, projectRoot, runBlock } from './index.js'

// The in-memory app the repository keeps for this: examples/todo.
const example = path.resolve(import.meta.dirname, '../../../../examples/todo')

describe('projectRoot', () => {
  it('is the first directory with a package.json above the file', async () => {
    await expect(projectRoot(path.join(example, 'api.md'))).resolves.toBe(example)
    await expect(projectRoot(path.join(example, 'src/docs/deep/api.md'))).resolves.toBe(example)
  })

  it('is the directory of the file when none is found up to stop', async () => {
    const file = path.join(example, 'src/docs/api.md')
    await expect(projectRoot(file, path.join(example, 'src'))).resolves.toBe(path.dirname(file))
  })
})

describe('exec', () => {
  it('returns the standard output', async () => {
    await expect(exec('echo out; echo err >&2', example)).resolves.toStrictEqual({
      output: 'out\n',
      ok: true,
    })
  })

  it('returns the standard error when nothing was printed', async () => {
    await expect(exec('echo err >&2; exit 3', example)).resolves.toStrictEqual({
      output: 'err\n',
      ok: false,
    })
  })

  it('runs in cwd, with its node_modules/.bin first in PATH', async () => {
    await expect(exec('pwd; command -v hono', example)).resolves.toStrictEqual({
      output: `${example}\n${path.join(example, 'node_modules/.bin/hono')}\n`,
      ok: true,
    })
  })
})

describe('runBlock', () => {
  it('adds -J for the run, and writes the body alone', async () => {
    const { time, ...result } = await runBlock('hono request -P /api/todos/1 src/index.ts', example)
    const body = '{\n  "id": "1",\n  "title": "Write a Hono middleware",\n  "completed": false\n}'
    expect(result).toStrictEqual({
      response: {
        status: 200,
        headers: { 'content-type': 'application/json', 'x-example': 'todo' },
        lang: 'json',
        body,
      },
      written: { lang: 'json', body },
      ok: true,
      raw: false,
    })
    expect(time).toBeGreaterThan(0)
  })

  it('reads a text response and a status that is not 200', async () => {
    const root = await runBlock('hono request src/index.ts', example)
    expect(root.response).toStrictEqual({
      status: 200,
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      lang: 'text',
      body: 'Honoman example',
    })
    const missing = await runBlock('hono request -P /api/todos/999 src/index.ts', example)
    expect(missing.response).toStrictEqual({
      status: 404,
      headers: { 'content-type': 'application/json', 'x-example': 'todo' },
      lang: 'json',
      body: '{\n  "message": "Todo not found"\n}',
    })
  })

  it('sends the method, the headers and the body', async () => {
    const code = [
      'hono request -X POST -P /api/todos \\',
      "  -H 'Content-Type: application/json' \\",
      `  -d '{"title":"Try Honoman"}' \\`,
      '  src/index.ts',
    ].join('\n')
    const { response } = await runBlock(code, example)
    expect(response).toStrictEqual({
      status: 201,
      headers: { 'content-type': 'application/json', 'x-example': 'todo' },
      lang: 'json',
      body: '{\n  "id": "3",\n  "title": "Try Honoman",\n  "completed": false\n}',
    })
  })

  it('writes the whole output when the command has -J itself', async () => {
    const { response, written } = await runBlock(
      'hono request -J -X DELETE -P /api/todos/1 src/index.ts',
      example,
    )
    expect(response).toStrictEqual({
      status: 204,
      headers: { 'x-example': 'todo' },
      lang: 'text',
      body: '',
    })
    expect(written).toStrictEqual({
      lang: 'json',
      body: '{\n  "status": 204,\n  "body": "",\n  "headers": {\n    "x-example": "todo"\n  }\n}',
    })
  })

  it('runs a command with -i as it is written', async () => {
    const { response, written, ok, raw } = await runBlock('hono request -i src/index.ts', example)
    expect(ok).toBe(true)
    expect(raw).toBe(true)
    expect(written).toStrictEqual(response)
    expect(response.lang).toBe('text')
    // The status line, the headers (which `hono request` prints in bold), an empty line and
    // the body: what `-i` prints, not what `-J` does.
    const lines = response.body.split('\n')
    expect(lines.at(0)).toBe('200')
    expect(lines.slice(-2)).toStrictEqual(['', 'Honoman example'])
  })

  it('returns the error of a command that failed', async () => {
    const { response, ok } = await runBlock('hono request src/nope.ts', example)
    expect(ok).toBe(false)
    expect(response.lang).toBe('text')
    expect(response.body.split('\n').find((line) => line.startsWith('Error:'))).toBe(
      'Error: Entry file src/nope.ts does not exist',
    )
  })
})
