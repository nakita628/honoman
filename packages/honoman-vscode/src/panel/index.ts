// The side panel of a `hono request` block: the request as a form, and the response. One
// panel for Send and Edit alike, reused for every block.
import { randomBytes } from 'node:crypto'
import path from 'node:path'

import type { Webview, WebviewPanel } from 'vscode'
import {
  env,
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
import { buildCommand, findHonoRequestBlocks, parseCommand } from '../utils/index.js'
import panelHtml from '../webview/index.html'

/** The block the panel shows. `code` and `result` follow what is sent from it. */
type Target = {
  readonly uri: Uri
  code: string
  readonly form: Form
  result: RunResult | undefined
}

let panel: WebviewPanel | undefined = undefined
let target: Target | undefined = undefined
let busy = false

// Where the build puts the scripts, next to the bundle this module is part of: `dist` of the
// repository, the root of an installed extension.
const scripts = Uri.file(import.meta.dirname)

function post(message: PanelMessage) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `Webview.postMessage` of VS Code, which takes no origin, not `window.postMessage`
  void panel?.webview.postMessage(message)
}

function setBusy(value: boolean) {
  busy = value
  post({ type: 'busy', busy })
}

/**
 * Rewrites a block of the Markdown file to `command`.
 *
 * The block is found again by its code right before the edit: a line number goes stale
 * while a request is on its way and the file is edited.
 */
async function replaceBlock(uri: Uri, code: string, command: string) {
  if (code === command) return true
  const doc = await workspace.openTextDocument(uri)
  const block = findHonoRequestBlocks(doc.getText()).find((found) => found.code === code)
  if (!block) {
    void window.showWarningMessage(
      'Honoman: the block was not found. It may have been edited in the Markdown file.',
    )
    return false
  }
  const change = new WorkspaceEdit()
  const last = block.end - 1
  change.replace(uri, new Range(block.line + 1, 0, last, doc.lineAt(last).text.length), command)
  await workspace.applyEdit(change)
  return true
}

/** Runs a block and shows the response in the panel. The Markdown file is not changed. */
async function run(current: Target) {
  if (busy) return
  setBusy(true)
  try {
    // The project the Markdown file belongs to. A workspace that is the parent of several
    // projects still runs the command in the project of the file; the search stops at the
    // workspace folder.
    const cwd = await projectRoot(
      current.uri.fsPath,
      workspace.getWorkspaceFolder(current.uri)?.uri.fsPath,
    )
    // oxlint-disable-next-line no-param-reassign -- the panel reads the result of its target when it is shown again
    current.result = await window.withProgress(
      { location: ProgressLocation.Window, title: 'Honoman' },
      () => runBlock(current.code, cwd),
    )
    // The result of a block the panel has moved away from is not shown.
    if (target === current) post({ type: 'result', result: current.result })
  } finally {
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
  if (!(await replaceBlock(current.uri, current.code, command))) return
  current.code = command
  await run(current)
}

/** The HTML of the panel. Only the script that carries the nonce runs. */
function panelPage(webview: Webview) {
  return panelHtml
    .replaceAll('{{nonce}}', randomBytes(16).toString('hex'))
    .replaceAll(
      '{{webview}}',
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
  created.webview.html = panelPage(created.webview)
  created.onDidDispose(() => {
    panel = undefined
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
  panel.title = `Honoman: ${path.basename(uri.fsPath)}:${block.line + 1}`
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
