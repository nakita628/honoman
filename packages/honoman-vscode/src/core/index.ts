// Runs a `hono request` block in the project its Markdown file belongs to.
import fsp from 'node:fs/promises'
import { STATUS_CODES } from 'node:http'
import path from 'node:path'

import { exec as spawnCommand } from 'tinyexec'

import type { RunResult } from '../types/index.js'
import { readOutput, toJsonCommand } from '../utils/index.js'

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

/** Stops a command and everything it started. */
function stopGroup(pid: number | undefined) {
  if (pid === undefined) return
  try {
    // A negative id is the process group: the command leads one of its own (`detached`).
    process.kill(-pid, 'SIGTERM')
  } catch {
    // It has ended already, or this is Windows, which has no process groups.
  }
}

/**
 * Runs a command with bash in `cwd`. tinyexec puts `node_modules/.bin` of `cwd` first in
 * PATH, so a project that has `@hono/cli` installed needs no global `hono`.
 *
 * The result is the standard output, or the standard error when nothing was printed (the
 * command was not found, the app did not build).
 *
 * `signal` stops the command, and the app it started with it: stopping bash alone would
 * leave the app running, and this waiting for an output that never closes. What was printed
 * until then is the result.
 */
export async function exec(code: string, cwd: string, signal?: AbortSignal) {
  const running = spawnCommand('bash', ['-c', code], {
    nodeOptions: {
      cwd,
      env: { NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      // Not on Windows, which has no such group, and where it would open a console window.
      detached: process.platform !== 'win32',
      windowsHide: true,
    },
  })
  const stop = () => {
    stopGroup(running.pid)
    // And bash itself, which is all there is to stop where there is no group.
    running.kill()
  }
  signal?.addEventListener('abort', stop, { once: true })
  if (signal?.aborted) stop()
  try {
    const { stdout, stderr } = await running
    return stdout.trim() === '' ? stderr : stdout
  } catch (error) {
    return String(error)
  } finally {
    signal?.removeEventListener('abort', stop)
  }
}

/**
 * Runs a `hono request` block in `cwd`.
 *
 * `-J` is added for the run only, to learn the status and the headers; the command in the
 * Markdown is not changed. A command with an option that changes what is printed (`-i`,
 * `-o`, ...) runs as it is written.
 */
export async function runBlock(
  code: string,
  cwd: string,
  signal?: AbortSignal,
): Promise<RunResult> {
  const jsonCommand = toJsonCommand(code)
  const started = Date.now()
  const output = await exec(jsonCommand ?? code, cwd, signal)
  const time = Date.now() - started
  return { response: readOutput(output, jsonCommand !== undefined, STATUS_CODES), time }
}
