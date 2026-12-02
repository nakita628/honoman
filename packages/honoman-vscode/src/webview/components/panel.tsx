import type { ReactNode, Ref, SubmitEvent } from 'react'
import { useCallback, useMemo } from 'react'

import type { RequestTab, ResponseTab, State } from '../state.js'
import { REQUEST_TABS, requestCounts } from '../state.js'
import { AppFile } from './app-file.js'
import { Bar } from './bar.js'
import { Pairs } from './pairs.js'
import { Response } from './response.js'
import type { RowHandlers } from './row.js'
import { Tabs } from './tabs.js'

/** What the panel asks to be done. It only says so: none of it happens here. */
type PanelHandlers = RowHandlers & {
  readonly onMethodChange: (method: string) => void
  readonly onPathChange: (path: string) => void
  readonly onPathBlur: () => void
  readonly onFileChange: (file: string) => void
  readonly onSelectTab: (tab: RequestTab) => void
  readonly onSelectResponseTab: (tab: ResponseTab) => void
  readonly onFormat: () => void
  readonly onSend: () => void
  readonly onCancel: () => void
  readonly onCopy: (text: string) => void
}

type Props = PanelHandlers & {
  readonly state: State
  readonly styles: string
  /** What lets the styles past the Content-Security-Policy of the page. */
  readonly nonce: string
  readonly formRef: Ref<HTMLFormElement>
  /** The two editors, which act on the page and so are made outside. */
  readonly bodyEditor: ReactNode
  readonly viewer: ReactNode
}

/**
 * The panel: the request as a form, and under it the response. What it draws is `state` and
 * nothing else.
 */
export function Panel(props: Props) {
  const { state, formRef, onSend } = props
  const handleSubmit = useCallback(
    (event: SubmitEvent) => {
      event.preventDefault()
      onSend()
    },
    [onSend],
  )
  const { tab, query, headers, hasBody } = state
  const { onSelectTab } = props
  // Made again only when a tab or a count changes: typing in Path leaves the tabs alone.
  const requestTabs = useMemo(
    () => (
      <Tabs
        tabs={REQUEST_TABS}
        active={tab}
        counts={requestCounts(query, headers, hasBody)}
        onSelect={onSelectTab}
      />
    ),
    [tab, query, headers, hasBody, onSelectTab],
  )
  return (
    <>
      <style nonce={props.nonce}>{props.styles}</style>
      <form ref={formRef} onSubmit={handleSubmit}>
        <Bar
          method={state.method}
          path={state.path}
          busy={state.busy}
          onMethodChange={props.onMethodChange}
          onPathChange={props.onPathChange}
          onPathBlur={props.onPathBlur}
          onCancel={props.onCancel}
        />
        {requestTabs}
        <div className="pane" hidden={state.tab !== 'query'}>
          <Pairs
            table="query"
            rows={state.query}
            onCellChange={props.onCellChange}
            onRemove={props.onRemove}
          />
        </div>
        <div className="pane" hidden={state.tab !== 'headers'}>
          <Pairs
            table="headers"
            rows={state.headers}
            onCellChange={props.onCellChange}
            onRemove={props.onRemove}
          />
        </div>
        <div className="pane" hidden={state.tab !== 'body'}>
          {props.bodyEditor}
          <div className="tools">
            <button type="button" className="secondary" onClick={props.onFormat}>
              Format JSON
            </button>
            <span className="hint error">{state.bodyError}</span>
          </div>
        </div>
        <div className="pane" hidden={state.tab !== 'app'}>
          <AppFile file={state.file} onChange={props.onFileChange} />
        </div>
        <p className="hint">
          Send also rewrites the block in the Markdown file to match this form (Ctrl+Enter sends
          too).
        </p>
      </form>
      <Response
        result={state.result}
        busy={state.busy}
        tab={state.responseTab}
        viewer={props.viewer}
        onSelectTab={props.onSelectResponseTab}
        onCopy={props.onCopy}
      />
    </>
  )
}
