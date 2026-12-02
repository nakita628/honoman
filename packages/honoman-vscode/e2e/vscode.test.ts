// The extension in a real VS Code: the build `vp pack` made, loaded as F5 loads it, and driven
// through the window as a person would (Playwright attaches to the Electron of VS Code).
//
// This is the test of everything the other tests stand in for: the CodeLens, the panel as a
// webview of VS Code under its Content-Security-Policy, the rewrite of the Markdown file, the
// preview, and stopping a command.
import type { ChildProcess } from 'node:child_process'
import { spawn } from 'node:child_process'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { downloadAndUnzipVSCode } from '@vscode/test-electron'
import type { FrameLocator, Page } from 'playwright-core'
import { _electron as electron } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test'

const root = path.join(import.meta.dirname, '..')
const example = path.join(root, '../../examples/todo')
// The VS Code the test runs in. A fixed one: the test reads the page of VS Code itself, which
// a new version is free to lay out differently.
const VSCODE_VERSION = '1.148.0'
// A display for a machine that has none (a container, a runner): VS Code is not headless.
const DISPLAY = ':97'
/** How long to wait for VS Code to do what was asked: it starts an extension host first. */
const SLOW = { timeout: 30_000 }
// Longer than several such waits in a row, so that a step that never comes fails by its own
// name and not as a test that ran out of time.
const TEST_TIMEOUT = 150_000
// Where the window is drawn when a test fails: what VS Code showed is most of the answer.
const FAILURES = path.join(root, 'e2e/.failures')

/** The page of a webview, which is a frame inside a frame. */
function webviewOf(page: Page): FrameLocator {
  return page.frameLocator('iframe.webview').frameLocator('iframe#active-frame')
}

function lens(page: Page, title: string) {
  return page.locator('.codelens-decoration a', { hasText: title }).first()
}

// Tried again when it fails: about one run in five, the window of VS Code itself crashes in a
// container ("Target crashed"), whatever the test was doing.
// oxlint-disable-next-line jest/valid-describe-callback -- the options of vitest go between the name and the callback, which the rule of jest does not know
describe('the extension in VS Code', { retry: 2 }, () => {
  let executable = ''
  let display: ChildProcess | undefined = undefined

  beforeAll(async () => {
    executable = await downloadAndUnzipVSCode({
      version: VSCODE_VERSION,
      cachePath: path.join(root, '.vscode-test'),
    })
    // oxlint-disable-next-line node/no-process-env -- whether this machine has a display is in its environment
    if (process.platform === 'linux' && process.env.DISPLAY === undefined) {
      display = spawn('Xvfb', [DISPLAY, '-screen', '0', '1400x1000x24'], { stdio: 'ignore' })
      await sleep(1000)
    }
  }, 600_000)

  afterAll(() => {
    display?.kill()
  })

  /** Starts VS Code on examples/todo with `file` open, and closes it whatever `use` does. */
  async function inVscode(name: string, file: string, use: (page: Page) => Promise<void>) {
    // User data of its own for every window: what one test leaves (a file that was changed
    // and not saved, which VS Code brings back) is not there for the next.
    const userData = await fsp.mkdtemp(path.join(os.tmpdir(), 'honoman-vscode-'))
    await fsp.mkdir(path.join(userData, 'User'), { recursive: true })
    // Short enough to wait for in a test, long enough to press Cancel first.
    await fsp.writeFile(
      path.join(userData, 'User/settings.json'),
      JSON.stringify({ 'honoman.timeout': 6 }),
    )
    const app = await electron.launch({
      executablePath: executable,
      args: [
        '--no-sandbox',
        '--disable-gpu',
        // In a container /dev/shm is small, and a window that runs out of it crashes.
        '--disable-dev-shm-usage',
        '--disable-updates',
        '--skip-welcome',
        '--skip-release-notes',
        '--disable-workspace-trust',
        // Every extension but this one.
        '--disable-extensions',
        `--extensionDevelopmentPath=${root}`,
        `--user-data-dir=${userData}`,
        example,
        file,
      ],
      // oxlint-disable-next-line node/no-process-env -- VS Code runs in the environment of the test, on the display made for it
      env: { ...process.env, ...(display ? { DISPLAY } : {}) },
    })
    try {
      const page = await app.firstWindow()
      try {
        await use(page)
      } catch (error) {
        try {
          await fsp.mkdir(FAILURES, { recursive: true })
          await page.screenshot({ path: path.join(FAILURES, `${name}.png`) })
        } catch {
          // A window that crashed has nothing to draw: the error of the test is the one to show.
        }
        throw error
      }
    } finally {
      // Stopped, not closed: a window with a file that was changed and not saved asks before
      // it closes, and nobody is there to answer.
      const closed = app.waitForEvent('close')
      app.process().kill('SIGKILL')
      await closed
      // VS Code is still writing its caches for a moment after its window is closed.
      await fsp.rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    }
  }

  it(
    'sends a block from its CodeLens and shows the response in the panel',
    async () => {
      await inVscode('send', path.join(example, 'api.md'), async (page) => {
        await lens(page, 'Send').click(SLOW)
        const panel = webviewOf(page)
        await panel.locator('.status').waitFor(SLOW)
        expect(await panel.locator('.status').textContent()).toBe('200 OK')
        expect(await panel.locator('.response .cm-content').innerText()).toBe('Honoman example')
        expect(await panel.locator('select').inputValue()).toBe('GET')
        expect(await panel.locator('input[aria-label=Path]').inputValue()).toBe('/')
        // The styles of the panel got past the Content-Security-Policy: without them the page
        // has the padding VS Code gives it (0 20px).
        expect(await panel.locator('body').evaluate((body) => getComputedStyle(body).padding)).toBe(
          '12px 16px',
        )
        expect(await page.locator('.tab', { hasText: 'Honoman: api.md:13' }).count()).toBe(1)
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'rewrites the block of the Markdown file to the form that was sent',
    async () => {
      await inVscode('rewrite', path.join(example, 'api.md'), async (page) => {
        await lens(page, 'Edit').click(SLOW)
        const panel = webviewOf(page)
        await panel.locator('input[aria-label=Path]').click(SLOW)
        // ✎ Edit moved the focus to the panel. The CodeLens of the editor is still one that
        // can be clicked (a link): VS Code would leave it as text until the focus came back.
        await lens(page, 'Send').waitFor(SLOW)
        await panel.locator('input[aria-label=Path]').fill('/api/todos/1', SLOW)
        await panel.locator('.bar button', { hasText: 'Send' }).click()
        await panel.locator('.status').waitFor(SLOW)
        expect(await panel.locator('.status').textContent()).toBe('200 OK')
        expect(await panel.locator('.response .cm-content').innerText()).toBe(
          '{\n  "id": "1",\n  "title": "Write a Hono middleware",\n  "completed": false\n}',
        )
        // The file is changed in the editor, not saved: the line of the path now reads the new one.
        await page.locator('.view-line', { hasText: '-P /api/todos/1' }).first().waitFor(SLOW)
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'stops a command on Cancel, and one that takes longer than honoman.timeout',
    async () => {
      await inVscode('stop', path.join(root, 'e2e/fixture/slow.md'), async (page) => {
        await lens(page, 'Send').click(SLOW)
        const panel = webviewOf(page)
        await panel.locator('.bar button', { hasText: 'Cancel' }).click(SLOW)
        await panel.locator('.bar button', { hasText: 'Send' }).waitFor(SLOW)
        expect(await panel.locator('.response .cm-content').innerText()).toBe('Cancelled.')
        // From the CodeLens again: Send of the panel writes the command anew from its form, and
        // the `sleep` after it is not part of the form. The focus is in the panel, where
        // Cancel was clicked: the CodeLens of the editor beside it still takes the click.
        await lens(page, 'Send').click()
        await panel.locator('.bar button', { hasText: 'Cancel' }).waitFor(SLOW)
        await panel.locator('.bar button', { hasText: 'Send' }).waitFor(SLOW)
        expect(await panel.locator('.response .cm-content').innerText()).toBe(
          'No response after 6 s, so the command was stopped. The setting honoman.timeout says how long to wait (0 is for ever).',
        )
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'draws Send and Edit above a block in the Markdown preview',
    async () => {
      await inVscode('preview', path.join(example, 'api.md'), async (page) => {
        await lens(page, 'Send').waitFor(SLOW)
        await page.keyboard.press('Control+K')
        await page.keyboard.press('V')
        const preview = webviewOf(page)
        await preview.locator('.honoman').first().waitFor(SLOW)
        expect(
          await preview.locator('.honoman').first().locator('a').allTextContents(),
        ).toStrictEqual(['▶ Send', '✎ Edit'])
      })
    },
    TEST_TIMEOUT,
  )
})
