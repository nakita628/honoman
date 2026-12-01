// The extension, as the panel sees it.
import type { HostMessage } from '../../types/index.js'

declare function acquireVsCodeApi(): { readonly postMessage: (message: unknown) => void }

const vscode = acquireVsCodeApi()

/** Sends a message to the extension. */
export function post(message: HostMessage) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `postMessage` of the VS Code API, which takes no origin, not `window.postMessage`
  vscode.postMessage(message)
}
