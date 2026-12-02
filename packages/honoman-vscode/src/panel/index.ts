// The side panel of a `hono request` block: the request as a form, and the response. One
// panel for Send and Edit alike, reused for every block.
import { randomBytes } from 'node:crypto'
import path from 'node:path'

import type { Webview, WebviewPanel } from 'vscode'
import {
  env,
  EventEmitter,
  ProgressLocation,
  Range,
  Uri,
  ViewColumn,
  window,
  workspace,
  WorkspaceEdit,
} from 'vscode'

import { projectRoot, runBlock } from '../core/index.js'
import { read } from '../guard/index.js'
import { HostMessageSchema } from '../schema/index.js'
import type { Form, PanelMessage, RunResult } from '../types/index.js'
import {
  buildCommand,
  codeRange,
  findHonoRequestBlocks,
  panelPage,
  panelTitle,
  parseCommand,
  stoppedBody,
} from '../utils/index.js'
import panelHtml from '../webview/index.html'

/** The block the panel shows. `code` and `result` follow what is sent from it (`update`). */
type Target = {
  readonly uri: Uri
  readonly code: string
  readonly form: Form
  readonly result: RunResult | undefined
}

let panel: WebviewPanel | undefined = undefined
let target: Target | undefined = undefined
let busy = false

// VS Code stops refreshing the CodeLens of an editor that loses the focus, and draws the ones
// it remembers, which cannot be clicked, until the focus comes back: with the focus in the
// panel, ▶ Send above a block took two clicks. A provider that says its CodeLens changed is
// asked again whatever has the focus, so the panel says so when it takes it.
// oxlint-disable-next-line unicorn/prefer-event-target -- `EventEmitter` of VS Code, whose `event` is what a CodeLens provider is given, not the one of Node
const lensesStale = new EventEmitter<void>()

/** Fires when the CodeLens of the editor has to be asked for again. */
export const onDidChangeCodeLenses = lensesStale.event
// What stops the request that is on its way: Cancel, or `honoman.timeout`.
let stopper: AbortController | undefined = undefined

// Where the build puts the scripts, next to the bundle this module is part of: `dist` of the
// repository, the root of an installed extension.
const scripts = Uri.file(import.meta.dirname)

function post(message: PanelMessage) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `Webview.postMessage` of VS Code, which takes no origin, not `window.postMessage`
  void panel?.webview.postMessage(message)
}

/**
 * A target with `change` made to it. It takes the place of `of` as the block the panel
 * shows, unless the panel has moved to another block in the meantime.
 */
function update(of: Target, change: Partial<Pick<Target, 'code' | 'result'>>): Target {
  const next = { ...of, ...change }
  if (target === of) target = next
  return next
}

/** Stops the request that is on its way, if there is one. */
export function cancel() {
  stopper?.abort('cancel')
}

/** `honoman.timeout` in seconds: how long a request may take. 0 is for ever. */
function timeoutSeconds() {
  const seconds: unknown = workspace.getConfiguration('honoman').get('timeout')
  return typeof seconds === 'number' && seconds > 0 ? seconds : 0
}

function setBusy(value: boolean) {
  busy = value
  post({ type: 'busy', busy })
}

/**
 * Rewrites a block of the Markdown file to `command`, and returns the code the block has
 * now: `undefined` when the block is gone. The block is found again by its code right before
 * the edit (`codeRange`).
 */
async function replaceBlock(uri: Uri, code: string, command: string) {
  if (code === command) return command
  const doc = await workspace.openTextDocument(uri)
  const range = codeRange(doc.getText(), code)
  if (!range) {
    void window.showWarningMessage(
      'Honoman: the block was not found. It may have been edited in the Markdown file.',
    )
    return undefined
  }
  const change = new WorkspaceEdit()
  change.replace(uri, new Range(range.startLine, 0, range.endLine, range.endColumn), command)
  await workspace.applyEdit(change)
  return command
}

/** Runs a block and shows the response in the panel. The Markdown file is not changed. */
async function run(current: Target) {
  if (busy) return
  setBusy(true)
  const controller = new AbortController()
  stopper = controller
  const seconds = timeoutSeconds()
  const timer =
    seconds > 0
      ? setTimeout(() => {
          controller.abort('timeout')
        }, seconds * 1000)
      : undefined
  try {
    // The project the Markdown file belongs to. A workspace that is the parent of several
    // projects still runs the command in the project of the file; the search stops at the
    // workspace folder.
    const cwd = await projectRoot(
      current.uri.fsPath,
      workspace.getWorkspaceFolder(current.uri)?.uri.fsPath,
    )
    const ran = await window.withProgress(
      { location: ProgressLocation.Window, title: 'Honoman' },
      () => runBlock(current.code, cwd, controller.signal),
    )
    const { signal } = controller
    // A run that was stopped printed part of a response at most: why it stopped is shown.
    const result: RunResult = signal.aborted
      ? {
          time: ran.time,
          response: {
            lang: 'text',
            body: stoppedBody(signal.reason === 'timeout' ? 'timeout' : 'cancel', seconds),
          },
        }
      : ran
    const shown = update(current, { result })
    // The result of a block the panel has moved away from is not shown.
    if (target === shown) post({ type: 'result', result })
  } finally {
    clearTimeout(timer)
    stopper = undefined
    setBusy(false)
  }
}

async function onMessage(value: unknown) {
  const message = read(HostMessageSchema, value)
  if (!message || !target) return
  if (message.type === 'ready') {
    post({ type: 'load', form: target.form })
    post({ type: 'result', result: target.result })
    post({ type: 'busy', busy })
    // The panel has loaded: whatever opening it did to the editor beside it is over.
    lensesStale.fire()
    return
  }
  if (message.type === 'cancel') {
    cancel()
    return
  }
  if (message.type === 'copy') {
    await env.clipboard.writeText(message.text)
    window.setStatusBarMessage('Honoman: response copied', 2000)
    return
  }
  if (busy) return
  const current = target
  const command = buildCommand(message.form)
  const written = await replaceBlock(current.uri, current.code, command)
  if (written === undefined) return
  await run(update(current, { code: written }))
}

/** The HTML of the panel. Only the script that carries the nonce runs. */
function pageOf(webview: Webview) {
  return panelPage(
    panelHtml,
    randomBytes(16).toString('hex'),
    webview.asWebviewUri(Uri.joinPath(scripts, 'webview.iife.js')).toString(),
  )
}

function createPanel(focus: boolean) {
  const created = window.createWebviewPanel(
    'honoman.panel',
    'Honoman',
    { viewColumn: ViewColumn.Beside, preserveFocus: !focus },
    { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [scripts] },
  )
  created.webview.html = pageOf(created.webview)
  created.onDidDispose(() => {
    panel = undefined
    // Nobody is left to read the response.
    cancel()
  })
  created.onDidChangeViewState(() => {
    lensesStale.fire()
  })
  created.webview.onDidReceiveMessage((message: unknown) => {
    void onMessage(message)
  })
  return created
}

/** Loads a block into the panel. Without `focus` the editor keeps the focus. */
async function open(uri: Uri, line: number, focus: boolean) {
  const doc = await workspace.openTextDocument(uri)
  const block = findHonoRequestBlocks(doc.getText()).find((found) => found.line === line)
  if (!block) return undefined
  const opened: Target = {
    uri,
    code: block.code,
    form: parseCommand(block.code),
    result: undefined,
  }
  target = opened
  if (panel) {
    panel.reveal(ViewColumn.Beside, !focus)
  } else {
    panel = createPanel(focus)
  }
  panel.title = panelTitle(path.basename(uri.fsPath), block.line)
  post({ type: 'load', form: opened.form })
  post({ type: 'result', result: undefined })
  return opened
}

/** ▶ Send: opens the panel and runs the block. The editor keeps the focus. */
export async function send(uri: Uri, line: number) {
  if (busy) return
  const current = await open(uri, line, false)
  if (current) await run(current)
}

/** ✎ Edit: opens the panel and moves the focus to its form. */
export async function edit(uri: Uri, line: number) {
  await open(uri, line, true)
}
