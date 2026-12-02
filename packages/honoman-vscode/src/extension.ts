// What Honoman adds to VS Code: ▶ Send / ✎ Edit above each `hono request` block of a Markdown
// file, in the editor (a CodeLens) and in the preview.
import type { ExtensionContext, TextDocument } from 'vscode'
import { CodeLens, commands, languages, Range, Uri, window } from 'vscode'

import { cancel, edit, onDidChangeCodeLenses, send } from './panel/index.js'
import { handleUri, previewPlugin } from './preview/index.js'
import { findHonoRequestBlocks } from './utils/index.js'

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
  context.subscriptions.push(
    languages.registerCodeLensProvider(
      { language: 'markdown' },
      { provideCodeLenses, onDidChangeCodeLenses },
    ),
    commands.registerCommand('honoman.send', async (uri: unknown, line: unknown) => {
      if (uri instanceof Uri && typeof line === 'number') await send(uri, line)
    }),
    commands.registerCommand('honoman.edit', async (uri: unknown, line: unknown) => {
      if (uri instanceof Uri && typeof line === 'number') await edit(uri, line)
    }),
    window.registerUriHandler({ handleUri }),
  )
  // Called by VS Code through `markdown.markdownItPlugins` of package.json.
  return { extendMarkdownIt: previewPlugin(context.extension.id) }
}

/** A request that is on its way when the extension stops does not outlive it. */
export function deactivate() {
  cancel()
}
