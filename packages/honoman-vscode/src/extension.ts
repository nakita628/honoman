import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import path from 'node:path'

import type { ExtensionContext, TextDocument, WebviewPanel } from 'vscode'
import {
  CodeLens,
  commands,
  env,
  languages,
  ProgressLocation,
  Range,
  Uri,
  ViewColumn,
  window,
  workspace,
  WorkspaceEdit,
} from 'vscode'

import panelHtml from '../media/panel.html'
import { projectRoot, runBlock } from './core/index.js'
import { isRecord } from './guard/index.js'
import type { Form, Output } from './types/index.js'
import { buildCommand, findHonoRequestBlocks, formatResponse, parseCommand } from './utils/index.js'

/** The block the panel shows. `code` and `response` follow what is sent from it. */
type Target = {
  readonly uri: Uri
  code: string
  readonly form: Form
  response: (Output & { readonly time: number }) | undefined
}

/** The part of a markdown-it token a fence rule reads. */
type FenceToken = {
  readonly map: readonly [number, number] | null
  readonly level: number
  readonly markup: string
  readonly info: string
  readonly content: string
}

type FenceRenderer = {
  readonly renderToken: (tokens: readonly FenceToken[], index: number, options: unknown) => string
}

type FenceRule = (
  tokens: readonly FenceToken[],
  index: number,
  options: unknown,
  env: unknown,
  self: FenceRenderer,
) => string

/** The part of markdown-it the preview plugin touches. */
type MarkdownIt = {
  readonly renderer: { readonly rules: { fence?: FenceRule } }
}

// One panel for Send and Edit alike, reused for every block.
let panel: WebviewPanel | undefined = undefined
let target: Target | undefined = undefined
let busy = false

// A preview link carries this token, made anew on every start, so that a link from anywhere
// else cannot run a command.
const token = randomBytes(16).toString('hex')
let extensionId = 'nakita628.honoman'

/** The form a `send` message of the panel carries, or `undefined` when it is not one. */
function toForm(value: unknown): Form | undefined {
  if (!isRecord(value)) return undefined
  const { method, path: requestPath, headers, body, file, json } = value
  if (
    typeof method !== 'string' ||
    typeof requestPath !== 'string' ||
    typeof headers !== 'string' ||
    typeof body !== 'string' ||
    typeof file !== 'string' ||
    typeof json !== 'boolean'
  ) {
    return undefined
  }
  return { method, path: requestPath, headers, body, file, json }
}

function post(message: { readonly type: string; readonly [k: string]: unknown }) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `Webview.postMessage` of VS Code, which takes no origin, not `window.postMessage`
  void panel?.webview.postMessage(message)
}

function setBusy(value: boolean) {
  busy = value
  post({ type: 'busy', busy })
}

/**
 * The project the Markdown file belongs to. A workspace that is the parent of several
 * projects still runs the command in the project of the file; the search stops at the
 * workspace folder.
 */
function rootOf(uri: Uri) {
  return projectRoot(uri.fsPath, workspace.getWorkspaceFolder(uri)?.uri.fsPath)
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

/** Writes the response below a block, in place of the one that is there. */
async function writeResponse(uri: Uri, code: string, response: Output) {
  const doc = await workspace.openTextDocument(uri)
  // Found again by its code: the file may have been edited while the request was running.
  const block = findHonoRequestBlocks(doc.getText()).find((found) => found.code === code)
  if (!block) return
  const text = formatResponse(response)
  const change = new WorkspaceEdit()
  if (block.response) {
    const { start, end } = block.response
    change.replace(uri, new Range(start, 0, end, doc.lineAt(end).text.length), text)
  } else {
    change.insert(uri, doc.lineAt(block.end).range.end, `\n\n${text}`)
  }
  await workspace.applyEdit(change)
}

/**
 * Runs a block and shows the response in the panel. The Markdown file is not changed,
 * unless `honoman.writeResponse` is on: then the response is written below the block too.
 */
async function run(current: Target) {
  if (busy) return
  setBusy(true)
  try {
    const cwd = await rootOf(current.uri)
    const result = await window.withProgress(
      { location: ProgressLocation.Window, title: 'Honoman' },
      () => runBlock(current.code, cwd),
    )
    // oxlint-disable-next-line no-param-reassign -- the panel reads the response of its target when it is shown again
    current.response = { ...result.response, time: result.time }
    // The response of a block the panel has moved away from is not shown.
    if (target === current) post({ type: 'response', response: current.response })
    if (workspace.getConfiguration('honoman').get('writeResponse') === true) {
      await writeResponse(current.uri, current.code, result.written)
    }
  } finally {
    setBusy(false)
  }
}

async function onMessage(message: unknown) {
  if (!isRecord(message) || !target) return
  // The form asks for the state once it has loaded.
  if (message.type === 'ready') {
    post({ type: 'load', form: target.form })
    post({ type: 'response', response: target.response })
    post({ type: 'busy', busy })
    return
  }
  if (message.type === 'copy') {
    await env.clipboard.writeText(typeof message.text === 'string' ? message.text : '')
    window.setStatusBarMessage('Honoman: response copied', 2000)
    return
  }
  const form = toForm(message.form)
  if (message.type !== 'send' || !form || busy) return
  const current = target
  const command = buildCommand(form)
  if (!(await replaceBlock(current.uri, current.code, command))) return
  current.code = command
  await run(current)
}

/** The HTML of the panel. Only the script that carries the nonce runs. */
function formHtml() {
  return panelHtml.replaceAll('{{nonce}}', randomBytes(16).toString('hex'))
}

function createPanel(focus: boolean) {
  const created = window.createWebviewPanel(
    'honoman.panel',
    'Honoman',
    { viewColumn: ViewColumn.Beside, preserveFocus: !focus },
    { enableScripts: true, retainContextWhenHidden: true },
  )
  created.webview.html = formHtml()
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
    response: undefined,
  }
  target = opened
  if (panel) {
    panel.reveal(ViewColumn.Beside, !focus)
  } else {
    panel = createPanel(focus)
  }
  panel.title = `Honoman: ${path.basename(uri.fsPath)}:${block.line + 1}`
  post({ type: 'load', form: opened.form })
  post({ type: 'response', response: undefined })
  return opened
}

/** ▶ Send: opens the panel and runs the block. The editor keeps the focus. */
async function send(uri: Uri, line: number) {
  if (busy) return
  const current = await open(uri, line, false)
  if (current) await run(current)
}

/** ✎ Edit: opens the panel and moves the focus to its form. */
async function edit(uri: Uri, line: number) {
  await open(uri, line, true)
}

function previewLink(action: 'send' | 'edit', label: string, doc: Uri, line: number) {
  // The document URI is base64url: `Uri` hands a handler its query decoded, which a URI
  // inside a query would not survive.
  const query = `token=${token}&line=${line}&doc=${Buffer.from(doc.toString()).toString('base64url')}`
  const href = `${env.uriScheme}://${extensionId}/${action}?${query}`.replaceAll('&', '&amp;')
  return `<a href="${href}" style="margin-right: 1em; font-size: 0.85em; text-decoration: none;">${label}</a>`
}

/** The line of a fence the preview shows ▶ Send / ✎ Edit above, as the CodeLens does. */
function requestLine(fence: FenceToken) {
  const isRequest =
    fence.level === 0 &&
    fence.markup === '```' &&
    /^(?:bash|sh|shell)$/u.test(fence.info.trim()) &&
    /^\s*hono\s+request\b/u.test(fence.content)
  return isRequest ? fence.map?.[0] : undefined
}

/**
 * The Markdown preview: draws ▶ Send / ✎ Edit above a `hono request` block.
 *
 * The preview cannot call a command of an extension, so each link is a `vscode://` URI
 * that `handleUri` receives.
 */
function extendMarkdownIt(md: MarkdownIt) {
  const { fence } = md.renderer.rules
  // oxlint-disable-next-line no-param-reassign -- a markdown-it plugin installs its rule on the instance it is given
  md.renderer.rules.fence = (tokens, index, options, renderEnv, self) => {
    const html = fence
      ? fence(tokens, index, options, renderEnv, self)
      : self.renderToken(tokens, index, options)
    const fenceToken = tokens[index]
    const doc = isRecord(renderEnv) ? renderEnv.currentDocument : undefined
    const line = fenceToken ? requestLine(fenceToken) : undefined
    if (!(doc instanceof Uri) || line === undefined) return html
    return `<div class="honoman">${previewLink('send', '▶ Send', doc, line)}${previewLink('edit', '✎ Edit', doc, line)}</div>\n${html}`
  }
  return md
}

/** Receives a link of the preview (`vscode://<extension id>/send?...`). */
async function handleUri(uri: Uri) {
  const query = new URLSearchParams(uri.query)
  const line = Number(query.get('line'))
  const doc = query.get('doc')
  if (query.get('token') !== token || doc === null || doc === '' || !Number.isInteger(line)) {
    void window.showWarningMessage('Honoman: this link is out of date. Reopen the preview.')
    return
  }
  const docUri = Uri.parse(Buffer.from(doc, 'base64url').toString(), true)
  if (uri.path === '/send') await send(docUri, line)
  if (uri.path === '/edit') await edit(docUri, line)
}

function provideCodeLenses(doc: TextDocument) {
  return findHonoRequestBlocks(doc.getText()).flatMap(({ line }) => {
    const range = new Range(line, 0, line, 0)
    return [
      new CodeLens(range, { title: '▶ Send', command: 'honoman.send', arguments: [doc.uri, line] }),
      new CodeLens(range, { title: '✎ Edit', command: 'honoman.edit', arguments: [doc.uri, line] }),
    ]
  })
}

export function activate(context: ExtensionContext) {
  extensionId = context.extension.id
  context.subscriptions.push(
    languages.registerCodeLensProvider({ language: 'markdown' }, { provideCodeLenses }),
    commands.registerCommand('honoman.send', async (uri: unknown, line: unknown) => {
      if (uri instanceof Uri && typeof line === 'number') await send(uri, line)
    }),
    commands.registerCommand('honoman.edit', async (uri: unknown, line: unknown) => {
      if (uri instanceof Uri && typeof line === 'number') await edit(uri, line)
    }),
    window.registerUriHandler({ handleUri }),
  )
  // Called by VS Code through `markdown.markdownItPlugins` of package.json.
  return { extendMarkdownIt }
}
