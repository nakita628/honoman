// The editors of the panel: CodeMirror, which React only gives a place to. One to write the
// Body in, one to read the response in.
import type { CompletionContext } from '@codemirror/autocomplete'
import { json, jsonLanguage } from '@codemirror/lang-json'
import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import type { Diagnostic } from '@codemirror/lint'
import { linter } from '@codemirror/lint'
import { Compartment, EditorState } from '@codemirror/state'
import { tags } from '@lezer/highlight'
import { basicSetup, EditorView } from 'codemirror'

import { isRecord } from '../../guard/index.js'

// The colors of the VS Code theme, so the editor follows a change of theme with no reload.
const theme = EditorView.theme({
  '&': {
    color: 'var(--vscode-input-foreground)',
    backgroundColor: 'var(--vscode-input-background)',
    border: '1px solid var(--vscode-input-border, transparent)',
    borderRadius: '2px',
    fontSize: 'var(--vscode-editor-font-size)',
  },
  '&.cm-focused': { outline: '1px solid var(--vscode-focusBorder)', outlineOffset: '-1px' },
  '.cm-scroller': { fontFamily: 'var(--vscode-editor-font-family)' },
  '.cm-content': { caretColor: 'var(--vscode-editorCursor-foreground)' },
  '.cm-cursor': { borderLeftColor: 'var(--vscode-editorCursor-foreground)' },
  '.cm-gutters': {
    color: 'var(--vscode-editorLineNumber-foreground)',
    backgroundColor: 'transparent',
    border: 'none',
  },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'transparent' },
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
    { backgroundColor: 'var(--vscode-editor-selectionBackground)' },
  '&.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--vscode-editorBracketMatch-background)',
  },
  '.cm-tooltip': {
    color: 'var(--vscode-editorWidget-foreground)',
    backgroundColor: 'var(--vscode-editorWidget-background)',
    border: '1px solid var(--vscode-editorWidget-border, transparent)',
  },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    color: 'var(--vscode-list-activeSelectionForeground)',
    backgroundColor: 'var(--vscode-list-activeSelectionBackground)',
  },
})

// The same colors the response is drawn in.
const colors = HighlightStyle.define([
  { tag: tags.propertyName, color: 'var(--vscode-debugTokenExpression-name, #9cdcfe)' },
  { tag: tags.string, color: 'var(--vscode-debugTokenExpression-string, #ce9178)' },
  { tag: tags.number, color: 'var(--vscode-debugTokenExpression-number, #b5cea8)' },
  { tag: [tags.bool, tags.null], color: 'var(--vscode-debugTokenExpression-boolean, #569cd6)' },
])

// What both editors are made of.
const shared = [basicSetup, syntaxHighlighting(colors), theme]

const bodySize = EditorView.theme({ '.cm-scroller': { minHeight: '12em', maxHeight: '50vh' } })

const viewerLook = EditorView.theme({
  '&': { backgroundColor: 'var(--vscode-textCodeBlock-background)', border: 'none' },
  '.cm-scroller': { maxHeight: '70vh' },
})

/**
 * Marks what the parser of the editor could not read. `jsonParseLinter` of CodeMirror takes
 * the place from the message of `JSON.parse`, which this Chromium no longer puts there.
 */
function parseErrors(view: EditorView) {
  const found: Diagnostic[] = []
  // A body that is not JSON (a form, plain text) is not an error.
  if (!/^\s*[[{]/u.test(view.state.doc.toString())) return found
  syntaxTree(view.state).iterate({
    enter: ({ type, from, to }) => {
      if (type.isError) found.push({ from, to, severity: 'error', message: 'Not valid JSON' })
    },
  })
  return found
}

/** Adds every property name of a JSON value to `keys`. */
function collectKeys(value: unknown, keys: Set<string>) {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys)
    return
  }
  if (!isRecord(value)) return
  for (const [key, child] of Object.entries(value)) {
    keys.add(key)
    collectKeys(child, keys)
  }
}

/**
 * Puts the editor of the Body into `parent`. `onChange` hears on every change of the text
 * whether there is any.
 *
 * There is no schema of the app to complete from, so the names the editor suggests are the
 * property names of the responses seen so far (`suggest`).
 */
export function mountBody(parent: Element, onChange: (filled: boolean) => void) {
  const keys = new Set<string>()
  // The responses whose names are not in `keys` yet. Reading a long one takes a while, so it
  // waits until the page has nothing else to do, or until a completion is asked for.
  let unread: string[] = []
  const readResponses = () => {
    for (const response of unread) {
      try {
        collectKeys(JSON.parse(response), keys)
      } catch {
        // Not JSON after all: nothing to suggest.
      }
    }
    unread = []
  }
  const complete = (context: CompletionContext) => {
    const word = context.matchBefore(/\w+/u)
    if (!word) return null
    readResponses()
    return {
      from: word.from,
      options: [...keys, 'true', 'false', 'null'].map((label) => ({ label })),
    }
  }
  const view = new EditorView({
    parent,
    extensions: [
      bodySize,
      shared,
      json(),
      jsonLanguage.data.of({ autocomplete: complete }),
      linter(parseErrors),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange(update.state.doc.toString().trim() !== '')
      }),
    ],
  })
  return {
    get: () => view.state.doc.toString(),
    set: (text: string) => {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } })
    },
    /** Takes the property names of a JSON response as suggestions. */
    suggest: (response: string) => {
      unread.push(response)
      requestIdleCallback(readResponses)
    },
    destroy: () => {
      view.destroy()
    },
  }
}

/**
 * Puts the viewer of the response into `parent`: read-only, and drawn only as far as it is
 * scrolled, which is what keeps a long response cheap.
 */
export function mountViewer(parent: Element) {
  const language = new Compartment()
  const view = new EditorView({
    parent,
    extensions: [viewerLook, shared, EditorState.readOnly.of(true), language.of([])],
  })
  return {
    show: (text: string, lang: 'json' | 'text') => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        effects: language.reconfigure(lang === 'json' ? json() : []),
      })
    },
    destroy: () => {
      view.destroy()
    },
  }
}
