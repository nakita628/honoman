// The extension, as the panel sees it.
import type { HostMessage } from '../../types/index.js'

declare function acquireVsCodeApi(): { readonly postMessage: (message: unknown) => void }

const vscode = acquireVsCodeApi()

/** Sends a message to the extension. */
export function post(message: HostMessage) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `postMessage` of the VS Code API, which takes no origin, not `window.postMessage`
  vscode.postMessage(message)
}

/**
 * The nonce of the page: the Content-Security-Policy lets a style in only when it carries
 * it. It is read from the script the page was loaded with, which is not the first script of
 * the page: VS Code puts its own before it.
 */
export function pageNonce() {
  return [...document.scripts].find((script) => script.nonce !== '')?.nonce ?? ''
}
