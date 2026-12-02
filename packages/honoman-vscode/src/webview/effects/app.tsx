import { useCallback, useMemo, useRef } from 'react'

import { Panel } from '../components/panel.js'
import type { RequestTab, ResponseTab, Table } from '../state.js'
import { formatJson, jsonBodyOf, toForm } from '../state.js'
import type { BodyHandle } from './body-editor.js'
import { BodyEditor } from './body-editor.js'
import { post } from './host.js'
import { dispatch, usePanel } from './store.js'
import { useSubmitShortcut } from './use-submit-shortcut.js'
import { Viewer } from './viewer.js'

import styles from '../index.css?inline'

// What the panel asks for, done: a change of the state, or a message to the extension.

function handleMethodChange(value: string) {
  dispatch({ type: 'field', name: 'method', value })
}

function handlePathChange(value: string) {
  dispatch({ type: 'field', name: 'path', value })
}

function handlePathBlur() {
  dispatch({ type: 'moveQuery' })
}

function handleFileChange(value: string) {
  dispatch({ type: 'field', name: 'file', value })
}

function handleCellChange(table: Table, index: number, column: 0 | 1, text: string) {
  dispatch({ type: 'cell', table, index, column, text })
}

function handleRemove(table: Table, index: number) {
  dispatch({ type: 'remove', table, index })
}

function handleSelectTab(tab: RequestTab) {
  dispatch({ type: 'tab', tab })
}

function handleSelectResponseTab(tab: ResponseTab) {
  dispatch({ type: 'responseTab', tab })
}

function handleBodyChange(filled: boolean) {
  dispatch({ type: 'body', filled })
}

function handleCancel() {
  post({ type: 'cancel' })
}

function handleCopy(text: string) {
  post({ type: 'copy', text })
}

/**
 * The panel, alive: the one component that reads the store, and where the pure `Panel` is
 * given its handlers and its two editors.
 */
export function App({ nonce }: { readonly nonce: string }) {
  const state = usePanel()
  const form = useRef<HTMLFormElement>(null)
  const body = useRef<BodyHandle>(null)
  const completions = jsonBodyOf(state.result)
  const response = state.result?.response
  const bodyEditor = useMemo(
    () => (
      <BodyEditor
        ref={body}
        loaded={state.loaded}
        completions={completions}
        onChange={handleBodyChange}
      />
    ),
    [state.loaded, completions],
  )
  const viewer = useMemo(() => <Viewer response={response} />, [response])
  const handleFormat = useCallback(() => {
    const formatted = formatJson(body.current?.text() ?? '')
    if ('error' in formatted) dispatch({ type: 'bodyError', message: formatted.error })
    else body.current?.setText(formatted.text)
  }, [])
  // The state is read when the form is sent, not when it is drawn.
  const handleSend = useCallback(() => {
    dispatch({ type: 'moveQuery' })
    post({ type: 'send', form: toForm(usePanel.getState(), body.current?.text() ?? '') })
  }, [])
  useSubmitShortcut(form)
  return (
    <Panel
      state={state}
      styles={styles}
      nonce={nonce}
      formRef={form}
      bodyEditor={bodyEditor}
      viewer={viewer}
      onMethodChange={handleMethodChange}
      onPathChange={handlePathChange}
      onPathBlur={handlePathBlur}
      onFileChange={handleFileChange}
      onCellChange={handleCellChange}
      onRemove={handleRemove}
      onSelectTab={handleSelectTab}
      onSelectResponseTab={handleSelectResponseTab}
      onFormat={handleFormat}
      onSend={handleSend}
      onCancel={handleCancel}
      onCopy={handleCopy}
    />
  )
}
