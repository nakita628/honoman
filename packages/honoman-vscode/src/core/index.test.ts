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
    await expect(exec('echo out; echo err >&2', example)).resolves.toBe('out\n')
  })

  it('returns the standard error when nothing was printed', async () => {
    await expect(exec('echo err >&2; exit 3', example)).resolves.toBe('err\n')
  })

  it('runs in cwd, with its node_modules/.bin first in PATH', async () => {
    await expect(exec('pwd; command -v hono', example)).resolves.toBe(
      `${example}\n${path.join(example, 'node_modules/.bin/hono')}\n`,
    )
  })
})

describe('exec with a signal', () => {
  it('stops the command and what it started, and returns what was printed until then', async () => {
    const controller = new AbortController()
    setTimeout(() => {
      controller.abort('cancel')
    }, 300)
    const started = Date.now()
    // `sleep` is a child of bash: stopping bash alone would wait for it.
    await expect(exec('echo start; sleep 30; echo end', example, controller.signal)).resolves.toBe(
      'start\n',
    )
    expect(Date.now() - started).toBeLessThan(5000)
  })

  it('does not run a command whose signal has fired already', async () => {
    await expect(exec('sleep 1; echo ran', example, AbortSignal.abort('cancel'))).resolves.toBe('')
  })
})

describe('runBlock', () => {
  it('adds -J for the run, to read the status and the headers', async () => {
    const { response, time } = await runBlock('hono request -P /api/todos/1 src/index.ts', example)
    expect(response).toStrictEqual({
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'application/json', 'x-example': 'todo' },
      lang: 'json',
      body: '{\n  "id": "1",\n  "title": "Write a Hono middleware",\n  "completed": false\n}',
    })
    expect(time).toBeGreaterThan(0)
  })

  it('reads a text response and a status that is not 200', async () => {
    const root = await runBlock('hono request src/index.ts', example)
    expect(root.response).toStrictEqual({
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      lang: 'text',
      body: 'Honoman example',
    })
    const missing = await runBlock('hono request -P /api/todos/999 src/index.ts', example)
    expect(missing.response).toStrictEqual({
      status: 404,
      statusText: 'Not Found',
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
      statusText: 'Created',
      headers: { 'content-type': 'application/json', 'x-example': 'todo' },
      lang: 'json',
      body: '{\n  "id": "3",\n  "title": "Try Honoman",\n  "completed": false\n}',
    })
  })

  it('reads the response of a command that has -J itself', async () => {
    const { response } = await runBlock(
      'hono request -J -X DELETE -P /api/todos/1 src/index.ts',
      example,
    )
    expect(response).toStrictEqual({
      status: 204,
      statusText: 'No Content',
      headers: { 'x-example': 'todo' },
      lang: 'text',
      body: '',
    })
  })

  it('runs a command with -i as it is written', async () => {
    const { response } = await runBlock('hono request -i src/index.ts', example)
    expect('status' in response).toBe(false)
    expect(response.lang).toBe('text')
    // The status line, the headers (which `hono request` prints in bold), an empty line and
    // the body: what `-i` prints, not what `-J` does.
    const lines = response.body.split('\n')
    expect(lines.at(0)).toBe('200')
    expect(lines.slice(-2)).toStrictEqual(['', 'Honoman example'])
  })

  it('returns the error of a command that failed', async () => {
    const { response } = await runBlock('hono request src/nope.ts', example)
    expect(response.lang).toBe('text')
    expect(response.body.split('\n').filter((line) => line.startsWith('Error:'))).toStrictEqual([
      'Error: Entry file src/nope.ts does not exist',
    ])
  })
})
