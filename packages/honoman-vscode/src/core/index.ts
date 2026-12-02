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

/**
 * Runs a command with bash in `cwd`. tinyexec puts `node_modules/.bin` of `cwd` first in
 * PATH, so a project that has `@hono/cli` installed needs no global `hono`.
 *
 * The result is the standard output, or the standard error when nothing was printed (the
 * command was not found, the app did not build).
 */
export async function exec(code: string, cwd: string) {
  try {
    const { stdout, stderr } = await spawnCommand('bash', ['-c', code], {
      nodeOptions: { cwd, env: { NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] },
    })
    return stdout.trim() === '' ? stderr : stdout
  } catch (error) {
    return String(error)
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
  const output = await exec(jsonCommand ?? code, cwd)
  const time = Date.now() - started
  return { response: readOutput(output, jsonCommand !== undefined, STATUS_CODES), time }
}
