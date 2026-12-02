// The panel as the webview runs it: the built script in a real Chromium, with the extension
// played by this test. It sends the messages the extension would, and reads the page and the
// messages that come back.
//
// The script is the one `vp pack` builds (`pnpm test` builds it first), so this is also the
// test of the bundle: the Content-Security-Policy of the page is the one VS Code enforces.
import fsp from 'node:fs/promises'
import path from 'node:path'

import type { Browser, Page } from 'playwright-core'
import { chromium } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test'

import type { Form, HostMessage, PanelMessage } from '../src/types/index.js'
import { panelPage } from '../src/utils/index.js'

const root = path.join(import.meta.dirname, '..')
const ORIGIN = 'http://honoman.test'

const form: Form = {
  method: 'POST',
  path: '/api/todos',
  query: [
    ['a', '1'],
    ['b', 'x y'],
  ],
  headers: [
    ['Content-Type', 'application/json'],
    ['X-Id', '7'],
  ],
  body: '{"title":"Try"}',
  file: 'src/index.ts',
  json: true,
}

const todos = JSON.stringify([{ id: 1, title: 'x', completed: false }], null, 2)

const found: PanelMessage = {
  type: 'result',
  result: {
    time: 3,
    response: {
      status: 404,
      statusText: 'Not Found',
      lang: 'json',
      headers: { 'content-type': 'application/json' },
      body: todos,
    },
  },
}

/** A panel in a page of its own, and what it has sent to the extension. */
type Panel = {
  readonly page: Page
  readonly sent: HostMessage[]
  /** What the page reported as an error: an exception, or a line the CSP refused. */
  readonly errors: string[]
  readonly post: (message: PanelMessage) => Promise<void>
}

function tabs(page: Page) {
  return page.locator('.tabs button').allTextContents()
}

function inputs(page: Page, table: number) {
  return page
    .locator('.kv')
    .nth(table)
    .locator('input')
    .evaluateAll((all) =>
      all.map((input) => (input instanceof HTMLInputElement ? input.value : '')),
    )
}

describe('the panel in a browser', () => {
  let browser: Browser | undefined = undefined
  let html = ''
  let script = ''

  beforeAll(async () => {
    html = await fsp.readFile(path.join(root, 'src/webview/index.html'), 'utf8')
    script = await fsp.readFile(path.join(root, 'dist/webview.iife.js'), 'utf8')
    // In a container /dev/shm is small, and a page that runs out of it crashes: the long
    // response did, while the VS Code of the other e2e test was running.
    browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  })

  afterAll(async () => {
    await browser?.close()
  })

  /** Opens the panel, loaded with `form` as ✎ Edit loads it. */
  async function open(): Promise<Panel> {
    if (!browser) throw new Error('The browser did not start')
    const page = await browser.newPage({ viewport: { width: 700, height: 900 } })
    const sent: HostMessage[] = []
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await page.exposeFunction('honomanSent', (message: HostMessage) => {
      sent.push(message)
    })
    await page.addInitScript(
      'globalThis.acquireVsCodeApi = () => ({ postMessage: (message) => globalThis.honomanSent(message) })',
    )
    await page.route(`${ORIGIN}/**`, async (route) => {
      await (route.request().url() === `${ORIGIN}/webview.js`
        ? route.fulfill({ contentType: 'text/javascript', body: script })
        : route.fulfill({
            contentType: 'text/html',
            body: panelPage(html, 'testnonce', `${ORIGIN}/webview.js`),
          }))
    })
    await page.goto(`${ORIGIN}/`)
    const post = async (message: PanelMessage) => {
      await page.evaluate((posted) => {
        globalThis.postMessage(posted, '*')
      }, message)
    }
    await post({ type: 'load', form })
    await page.locator('input[aria-label=Path]').waitFor()
    return { page, sent, errors, post }
  }

  it('asks for the block when it starts, and draws the form it is given', async () => {
    const { page, sent, errors } = await open()
    expect(sent).toStrictEqual([{ type: 'ready' }])
    expect(await page.locator('select').inputValue()).toBe('POST')
    expect(await page.locator('input[aria-label=Path]').inputValue()).toBe('/api/todos')
    expect(await inputs(page, 0)).toStrictEqual(['a', '1', 'b', 'x y', '', ''])
    expect(await inputs(page, 1)).toStrictEqual([
      'Content-Type',
      'application/json',
      'X-Id',
      '7',
      '',
      '',
    ])
    expect(await tabs(page)).toStrictEqual([
      'Query(2)',
      'Headers(2)',
      'Body●',
      'App',
      'Body',
      'Headers',
    ])
    expect(await page.locator('form .cm-content').innerText()).toBe('{"title":"Try"}')
    expect(await page.locator('.response').innerText()).toBe(
      'Response\nBody\nHeaders\n\nPress Send to see the response here.',
    )
    expect(errors).toStrictEqual([])
    await page.close()
  })

  it('draws the response: the status with its name, the time, the body in colors', async () => {
    const { page, post, errors } = await open()
    await post(found)
    await page.locator('.status').waitFor()
    expect(await page.locator('.status').textContent()).toBe('404 Not Found')
    expect(await page.locator('.status').getAttribute('class')).toBe('status warn')
    expect(await page.locator('.meta .hint').textContent()).toBe('3 ms')
    expect(await page.locator('.response .cm-content').innerText()).toBe(todos)
    // A highlighted body is in spans, one for each token that has a color.
    expect(await page.locator('.response .cm-line span').count()).toBeGreaterThan(0)
    expect(await tabs(page)).toStrictEqual([
      'Query(2)',
      'Headers(2)',
      'Body●',
      'App',
      'Body',
      'Headers(1)',
    ])
    await page.locator('.response .tabs button').nth(1).click()
    expect(await page.locator('table').innerText()).toBe('content-type\tapplication/json')
    await page.getByText('Copy').click()
    await post({ type: 'result' })
    await page.locator('.status').waitFor({ state: 'detached' })
    expect(errors).toStrictEqual([])
    await page.close()
  })

  it('offers Cancel in place of Send while a request is on its way', async () => {
    const { page, sent, post } = await open()
    expect(await page.locator('.bar button').allTextContents()).toStrictEqual(['Send'])
    await post({ type: 'busy', busy: true })
    await page.locator('.bar button', { hasText: 'Cancel' }).click()
    await expect.poll(() => sent.length).toBe(2)
    expect(sent[1]).toStrictEqual({ type: 'cancel' })
    await post({ type: 'busy', busy: false })
    await page.locator('.bar button', { hasText: 'Send' }).waitFor()
    expect(await page.locator('.bar button').allTextContents()).toStrictEqual(['Send'])
    await page.close()
  })

  it('moves a query typed into Path to its table, and adds and removes rows', async () => {
    const { page } = await open()
    await page.locator('input[aria-label=Path]').fill('/api/items?c=3')
    await page.locator('form .tabs button', { hasText: 'Headers' }).click()
    expect(await page.locator('input[aria-label=Path]').inputValue()).toBe('/api/items')
    expect(await inputs(page, 0)).toStrictEqual(['a', '1', 'b', 'x y', 'c', '3', '', ''])
    const rows = page.locator('.pane:not([hidden]) .kv .row')
    await rows.last().locator('input').first().pressSequentially('Accept')
    await rows.nth(2).locator('input').nth(1).fill('text/plain')
    await rows.nth(1).locator('button').click()
    expect(await inputs(page, 1)).toStrictEqual([
      'Content-Type',
      'application/json',
      'Accept',
      'text/plain',
      '',
      '',
    ])
    await page.close()
  })

  it('completes a name of the response in the Body, marks bad JSON, and formats', async () => {
    const { page, post, errors } = await open()
    await post(found)
    await page.locator('form .tabs button', { hasText: 'Body' }).click()
    await page.locator('form .cm-content').click()
    await page.keyboard.press('Control+End')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.type(',"comp')
    await page.locator('.cm-tooltip-autocomplete').waitFor()
    expect(await page.locator('.cm-tooltip-autocomplete li').allTextContents()).toStrictEqual([
      'completed',
    ])
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.type(':tru')
    await page.locator('form .cm-lintRange-error').first().waitFor()
    await page.getByText('Format JSON').click()
    const refused = await page.locator('.hint.error').textContent()
    expect(refused?.slice(0, 15)).toBe('Not valid JSON:')
    await page.locator('form .cm-content').click()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+End')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.type('e')
    expect(await page.locator('.hint.error').textContent()).toBe('')
    await page.getByText('Format JSON').click()
    expect(await page.locator('form .cm-content').innerText()).toBe(
      '{\n  "title": "Try",\n  "completed": true\n}',
    )
    // The underline of the mark is an image in a data: URI, which the policy has to let in.
    expect(errors).toStrictEqual([])
    await page.close()
  })

  it('sends the form on Ctrl+Enter', async () => {
    const { page, sent } = await open()
    await page.locator('input[aria-label=Path]').fill('/api/items?c=3')
    await page.keyboard.press('Control+Enter')
    await expect.poll(() => sent.length).toBe(2)
    expect(sent[1]).toStrictEqual({
      type: 'send',
      form: {
        ...form,
        path: '/api/items',
        query: [
          ['a', '1'],
          ['b', 'x y'],
          ['c', '3'],
        ],
      },
    })
    await page.close()
  })

  it('draws a long response only as far as it is scrolled', async () => {
    const { page, post } = await open()
    const long = JSON.stringify(
      Array.from({ length: 20_000 }, (_, id) => ({ id, title: `item ${id}` })),
      null,
      2,
    )
    await post({
      type: 'result',
      result: {
        time: 9,
        response: { status: 200, statusText: 'OK', lang: 'json', headers: {}, body: long },
      },
    })
    await page.locator('.status').waitFor()
    // 80,002 lines in the response, a screenful of them in the page.
    expect(await page.locator('.response .cm-line').count()).toBeLessThan(200)
    await page.close()
  })

  it('does not draw the response again for a key typed into Path', async () => {
    const { page, post } = await open()
    await post(found)
    await page.locator('.status').waitFor()
    await page.evaluate(`
      globalThis.honomanMutations = 0
      globalThis.honomanLastMutation = performance.now()
      new MutationObserver((records) => {
        globalThis.honomanMutations += records.length
        globalThis.honomanLastMutation = performance.now()
      }).observe(document.querySelector('.response'), {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
    `)
    // The viewer goes on drawing for a moment after the status is there (it measures, then
    // colors): the count starts once the response has been still for a while.
    await expect
      .poll(() => page.evaluate<number>('performance.now() - globalThis.honomanLastMutation'))
      .toBeGreaterThan(400)
    await page.evaluate('globalThis.honomanMutations = 0')
    await page.locator('input[aria-label=Path]').pressSequentially('/more')
    expect(await page.evaluate<number>('globalThis.honomanMutations')).toBe(0)
    await page.close()
  })
})
