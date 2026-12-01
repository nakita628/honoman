import type { ReactNode, Ref, SubmitEvent } from 'react'
import { useCallback } from 'react'

import type { RequestTab, ResponseTab, State } from '../state.js'
import { AppFile } from './app-file.js'
import { Bar } from './bar.js'
import { BodyPane } from './body-pane.js'
import { Pairs } from './pairs.js'
import { RequestTabs } from './request-tabs.js'
import { Response } from './response.js'
import type { RowHandlers } from './row.js'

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
  readonly onCopy: (text: string) => void
}

type Props = PanelHandlers & {
  readonly state: State
  readonly styles: string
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
  return (
    <>
      <style>{props.styles}</style>
      <form ref={formRef} onSubmit={handleSubmit}>
        <Bar
          method={state.method}
          path={state.path}
          busy={state.busy}
          onMethodChange={props.onMethodChange}
          onPathChange={props.onPathChange}
          onPathBlur={props.onPathBlur}
        />
        <RequestTabs
          tab={state.tab}
          query={state.query}
          headers={state.headers}
          hasBody={state.hasBody}
          onSelect={props.onSelectTab}
        />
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
          <BodyPane editor={props.bodyEditor} error={state.bodyError} onFormat={props.onFormat} />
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
