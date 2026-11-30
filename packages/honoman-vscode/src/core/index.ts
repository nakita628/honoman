// Runs a `hono request` block in the project its Markdown file belongs to.
import type { ChildProcess } from 'node:child_process'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { text } from 'node:stream/consumers'

import type { RunResult } from '../types/index.js'
import { parseJsonOutput, parseOutput, toJsonCommand } from '../utils/index.js'

async function isFile(file: string) {
  try {
    const stat = await fsp.stat(file)
    return stat.isFile()
  } catch {
    return false
  }
}

/**
 * The project a Markdown file belongs to: the first directory with a `package.json`, going
 * up from the file. The search does not go above `stop`; without a `package.json` the
 * directory of the file is the project.
 */
export async function projectRoot(file: string, stop = path.parse(file).root) {
  const start = path.dirname(file)
  let dir = start
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- each step depends on the answer of the one below it
    if (await isFile(path.join(dir, 'package.json'))) return dir
    const parent = path.dirname(dir)
    if (dir === stop || parent === dir) return start
    dir = parent
  }
}

/** The exit code of a child process, once it has closed: `null` when a signal ended it. */
async function exitCodeOf(child: ChildProcess) {
  const args: readonly unknown[] = await once(child, 'close')
  return args.at(0)
}

/**
 * Runs a command with bash in `cwd`. `node_modules/.bin` goes first in PATH, so a project
 * that has `@hono/cli` installed needs no global `hono`.
 *
 * `output` is the standard output, or the standard error when nothing was printed (the
 * command was not found, the app did not build).
 */
export async function exec(code: string, cwd: string) {
  const env = {
    // oxlint-disable-next-line node/no-process-env -- the command runs in the environment of the caller, with PATH extended
    ...process.env,
    // oxlint-disable-next-line node/no-process-env -- as above
    PATH: `${path.join(cwd, 'node_modules', '.bin')}${path.delimiter}${process.env.PATH ?? ''}`,
    NO_COLOR: '1',
  }
  try {
    const child = spawn('bash', ['-c', code], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    const [stdout, stderr, exitCode] = await Promise.all([
      text(child.stdout),
      text(child.stderr),
      exitCodeOf(child),
    ])
    return { output: stdout.trim() === '' ? stderr : stdout, ok: exitCode === 0 }
  } catch (error) {
    return { output: String(error), ok: false }
  }
}

/**
 * Runs a `hono request` block in `cwd`.
 *
 * `-J` is added for the run only, to learn the status and the headers; the command in the
 * Markdown is not changed. A command with an option that changes what is printed (`-i`,
 * `-o`, ...) runs as it is written.
 */
export async function runBlock(code: string, cwd: string): Promise<RunResult> {
  const jsonCommand = toJsonCommand(code)
  const started = Date.now()
  const { output, ok } = await exec(jsonCommand ?? code, cwd)
  const time = Date.now() - started
  // Output that is not what `-J` prints (a build error) is shown as it is.
  const structured = jsonCommand === undefined ? undefined : parseJsonOutput(output)
  const plain = parseOutput(output)
  return {
    response: structured ?? plain,
    written:
      structured && jsonCommand !== code ? { lang: structured.lang, body: structured.body } : plain,
    time,
    ok,
    raw: jsonCommand === undefined,
  }
}
