// The Markdown preview: draws ▶ Send / ✎ Edit above a `hono request` block, as the CodeLens
// does in the editor.
//
// The preview cannot call a command of an extension, so each link is a `vscode://` URI that
// `handleUri` receives.
import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'

import { env, Uri, window } from 'vscode'

import { isRecord, read } from '../guard/index.js'
import { edit, send } from '../panel/index.js'
import { PreviewLinkSchema } from '../schema/index.js'
import { isRequestFence } from '../utils/index.js'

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

// A link carries this token, made anew on every start, so that a link from anywhere else
// cannot run a command.
const token = randomBytes(16).toString('hex')

/** The line ▶ Send / ✎ Edit of a fence act on, or `undefined` for a fence that has none. */
function requestLine(fence: FenceToken | undefined) {
  return fence?.level === 0 && isRequestFence(fence.markup, fence.info, fence.content)
    ? fence.map?.[0]
    : undefined
}

/** Receives a link of the preview (`vscode://<extension id>/send?...`). */
export async function handleUri(uri: Uri) {
  const link = read(PreviewLinkSchema, Object.fromEntries(new URLSearchParams(uri.query)))
  if (link?.token !== token) {
    void window.showWarningMessage('Honoman: this link is out of date. Reopen the preview.')
    return
  }
  const doc = Uri.parse(Buffer.from(link.doc, 'base64url').toString(), true)
  if (uri.path === '/send') await send(doc, link.line)
  if (uri.path === '/edit') await edit(doc, link.line)
}

/** The markdown-it plugin of the extension `extensionId`, which the links lead back to. */
export function previewPlugin(extensionId: string) {
  const link = (action: 'send' | 'edit', label: string, doc: Uri, line: number) => {
    // The document URI is base64url: `Uri` hands a handler its query decoded, which a URI
    // inside a query would not survive.
    const query = `token=${token}&line=${line}&doc=${Buffer.from(doc.toString()).toString('base64url')}`
    const href = `${env.uriScheme}://${extensionId}/${action}?${query}`.replaceAll('&', '&amp;')
    return `<a href="${href}" style="margin-right: 1em; font-size: 0.85em; text-decoration: none;">${label}</a>`
  }
  return (md: MarkdownIt) => {
    const { fence } = md.renderer.rules
    // oxlint-disable-next-line no-param-reassign -- a markdown-it plugin installs its rule on the instance it is given
    md.renderer.rules.fence = (tokens, index, options, renderEnv, self) => {
      const html = fence
        ? fence(tokens, index, options, renderEnv, self)
        : self.renderToken(tokens, index, options)
      // VS Code hands a rule of its preview the document being drawn.
      const doc = isRecord(renderEnv) ? renderEnv.currentDocument : undefined
      const line = requestLine(tokens[index])
      if (!(doc instanceof Uri) || line === undefined) return html
      return `<div class="honoman">${link('send', '▶ Send', doc, line)}${link('edit', '✎ Edit', doc, line)}</div>\n${html}`
    }
    return md
  }
}
