// The panel: the request form and the response. Built into one browser script (`pack` in
// vite.config.ts), which index.html loads. The page has nothing else: the styles are drawn
// from here too.
//
// The panel is in two halves that do not mix:
//
// - state.ts and components/ are pure. state.ts says what the panel shows and how that
//   changes; a component of components/ draws what it is given and reports what was done
//   to it. Neither reads or changes anything outside itself.
// - effects/ is everything that does: the store, the messages to the extension, the two
//   CodeMirror editors, the shortcut of the page, and `App`, which ties them to the pure
//   `Panel`.
//
// Here the two are put on the page and tied to the extension.
import { createRoot } from 'react-dom/client'

import { read } from '../guard/index.js'
import { PanelMessageSchema } from '../schema/index.js'
import { App } from './effects/app.js'
import { pageNonce, post } from './effects/host.js'
import { dispatch } from './effects/store.js'

// Every message of the extension is a change of the state.
globalThis.addEventListener('message', (event: MessageEvent<unknown>) => {
  const message = read(PanelMessageSchema, event.data)
  if (message) dispatch(message)
})

const root = document.querySelector('#root')
if (root) createRoot(root).render(<App nonce={pageNonce()} />)

// The extension answers with the form and the result of the block.
post({ type: 'ready' })
