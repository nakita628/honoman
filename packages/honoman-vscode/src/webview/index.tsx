// The panel: the request form and the response. Built into one browser script (`pack` in
// vite.config.ts), which index.html loads. The page has nothing else: the styles are drawn
// from here too.
//
// What the panel shows is decided in state.ts. Here is what acts on the world: drawing,
// the two editors, and the messages to and from the extension.
import type { Dispatch, SubmitEvent } from 'react'
import { memo, useEffect, useReducer, useRef } from 'react'
import { createRoot } from 'react-dom/client'

import { toPanelMessage } from '../guard/index.js'
import type { HostMessage, Pair, RunResult } from '../types/index.js'
import { mountBody, mountViewer } from './editor.js'
import type { Action, ResponseTab, Table } from './state.js'
import { filled, initialState, reduce, toForm } from './state.js'

import styles from './index.css?inline'

declare function acquireVsCodeApi(): { readonly postMessage: (message: unknown) => void }

type Tab<T extends string> = { readonly name: T; readonly label: string; readonly count?: string }

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

const STATUS: { readonly [status: number]: string } = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  304: 'Not Modified',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
}

const vscode = acquireVsCodeApi()

/** Sends a message to the extension. */
function post(message: HostMessage) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `postMessage` of the VS Code API, which takes no origin, not `window.postMessage`
  vscode.postMessage(message)
}

function countOf(items: readonly unknown[]) {
  return items.length > 0 ? `(${items.length})` : ''
}

function statusClass(status: number) {
  if (status < 300) return 'status ok'
  return status < 500 ? 'status warn' : 'status err'
}

function Tabs<T extends string>({
  tabs,
  active,
  onSelect,
}: {
  readonly tabs: readonly Tab<T>[]
  readonly active: T
  readonly onSelect: (name: T) => void
}) {
  return (
    <div className="tabs">
      {tabs.map(({ name, label, count }) => (
        <button
          key={name}
          type="button"
          className={name === active ? 'active' : ''}
          onClick={() => {
            onSelect(name)
          }}
        >
          {label}
          <span className="count">{count}</span>
        </button>
      ))}
    </div>
  )
}

/**
 * A key and value table. Drawn again only when its own rows change: typing in Path or in
 * the other table leaves it alone.
 */
const Pairs = memo(
  ({
    table,
    rows,
    dispatch,
  }: {
    readonly table: Table
    readonly rows: readonly Pair[]
    readonly dispatch: Dispatch<Action>
  }) => (
    <div className="kv">
      {rows.map(([key, value], index) => (
        // A row has nothing of its own to tell it by but its place: the index is its key.
        <div className="row" key={index}>
          <input
            value={key}
            placeholder="Key"
            spellCheck={false}
            onChange={(event) => {
              dispatch({ type: 'row', table, index, pair: [event.target.value, value] })
            }}
          />
          <input
            value={value}
            placeholder="Value"
            spellCheck={false}
            onChange={(event) => {
              dispatch({ type: 'row', table, index, pair: [key, event.target.value] })
            }}
          />
          <button
            type="button"
            title="Remove"
            onClick={() => {
              dispatch({ type: 'remove', table, index })
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  ),
)

/** The response. Drawn again only for a new result: editing the request leaves it alone. */
const Response = memo(
  ({
    result,
    busy,
    tab,
    dispatch,
  }: {
    readonly result: RunResult | undefined
    readonly busy: boolean
    readonly tab: ResponseTab
    readonly dispatch: Dispatch<Action>
  }) => {
    const viewerElement = useRef<HTMLDivElement>(null)
    const viewer = useRef<ReturnType<typeof mountViewer>>(undefined)
    const response = result?.response
    const status = response && 'status' in response ? response.status : undefined
    const headers = response && 'headers' in response ? Object.entries(response.headers) : []

    useEffect(() => {
      if (!viewerElement.current) return undefined
      const mounted = mountViewer(viewerElement.current)
      viewer.current = mounted
      return () => {
        mounted.destroy()
      }
    }, [])

    useEffect(() => {
      if (response) viewer.current?.show(response.body || '(no body)', response.lang)
    }, [response])

    return (
      <section className={busy ? 'response busy' : 'response'}>
        <div className="meta">
          <h2>Response</h2>
          {status !== undefined && (
            <span className={statusClass(status)}>
              {[status, STATUS[status]].filter(Boolean).join(' ')}
            </span>
          )}
          <span className="hint">{result && `${result.time} ms`}</span>
          <span className="spacer" />
          {response && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                post({ type: 'copy', text: response.body })
              }}
            >
              Copy
            </button>
          )}
        </div>
        <Tabs
          tabs={[
            { name: 'body', label: 'Body' },
            { name: 'headers', label: 'Headers', count: countOf(headers) },
          ]}
          active={tab}
          onSelect={(name) => {
            dispatch({ type: 'responseTab', tab: name })
          }}
        />
        <div className="pane" hidden={tab !== 'body'}>
          {!response && <p className="hint">Press Send to see the response here.</p>}
          <div ref={viewerElement} hidden={!response} />
        </div>
        <div className="pane" hidden={tab !== 'headers'}>
          {headers.length === 0 ? (
            <p className="hint">No headers.</p>
          ) : (
            <table>
              <tbody>
                {headers.map(([key, value]) => (
                  <tr key={key}>
                    <td>{key}</td>
                    <td>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    )
  },
)

function Panel() {
  const [state, dispatch] = useReducer(reduce, initialState)
  const body = useRef<ReturnType<typeof mountBody>>(undefined)
  const bodyElement = useRef<HTMLDivElement>(null)
  const formElement = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!bodyElement.current) return undefined
    const mounted = mountBody(bodyElement.current, (isFilled) => {
      dispatch({ type: 'body', filled: isFilled })
    })
    body.current = mounted
    const onMessage = (event: MessageEvent<unknown>) => {
      const message = toPanelMessage(event.data)
      if (!message) return
      if (message.type === 'load') mounted.set(message.form.body)
      if (message.type === 'result' && message.result?.response.lang === 'json') {
        mounted.suggest(message.result.response.body)
      }
      dispatch(message)
    }
    // In the capture phase: the Body editor would take Ctrl+Enter as a new line.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      formElement.current?.requestSubmit()
    }
    globalThis.addEventListener('message', onMessage)
    document.addEventListener('keydown', onKeyDown, true)
    // The extension answers with the form and the result of the block.
    post({ type: 'ready' })
    return () => {
      globalThis.removeEventListener('message', onMessage)
      document.removeEventListener('keydown', onKeyDown, true)
      mounted.destroy()
    }
  }, [])

  const send = (event: SubmitEvent) => {
    event.preventDefault()
    dispatch({ type: 'moveQuery' })
    post({ type: 'send', form: toForm(state, body.current?.get() ?? '') })
  }

  const format = () => {
    try {
      const parsed: unknown = JSON.parse(body.current?.get() ?? '')
      body.current?.set(JSON.stringify(parsed, null, 2))
    } catch (error) {
      dispatch({
        type: 'bodyError',
        message: `Not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      })
    }
  }

  return (
    <>
      <style>{styles}</style>
      <form ref={formElement} onSubmit={send}>
        <div className="bar">
          <select
            aria-label="Method"
            value={state.method}
            onChange={(event) => {
              dispatch({ type: 'field', name: 'method', value: event.target.value })
            }}
          >
            {(METHODS.includes(state.method) ? METHODS : [...METHODS, state.method]).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <input
            aria-label="Path"
            placeholder="/api/todos"
            spellCheck={false}
            value={state.path}
            onChange={(event) => {
              dispatch({ type: 'field', name: 'path', value: event.target.value })
            }}
            onBlur={() => {
              dispatch({ type: 'moveQuery' })
            }}
          />
          <button className="primary" type="submit" disabled={state.busy}>
            {state.busy ? 'Sending…' : 'Send'}
          </button>
        </div>

        <Tabs
          tabs={[
            { name: 'query', label: 'Query', count: countOf(filled(state.query)) },
            { name: 'headers', label: 'Headers', count: countOf(filled(state.headers)) },
            { name: 'body', label: 'Body', count: state.hasBody ? '●' : '' },
            { name: 'app', label: 'App' },
          ]}
          active={state.tab}
          onSelect={(name) => {
            dispatch({ type: 'tab', tab: name })
          }}
        />
        <div className="pane" hidden={state.tab !== 'query'}>
          <Pairs table="query" rows={state.query} dispatch={dispatch} />
        </div>
        <div className="pane" hidden={state.tab !== 'headers'}>
          <Pairs table="headers" rows={state.headers} dispatch={dispatch} />
        </div>
        <div className="pane" hidden={state.tab !== 'body'}>
          <div ref={bodyElement} aria-label="Body" />
          <div className="tools">
            <button type="button" className="secondary" onClick={format}>
              Format JSON
            </button>
            <span className="hint error">{state.bodyError}</span>
          </div>
        </div>
        <div className="pane" hidden={state.tab !== 'app'}>
          <label className="field">
            <span className="hint">The Hono app file (the last argument of hono request)</span>
            <input
              placeholder="src/api/index.ts"
              spellCheck={false}
              value={state.file}
              onChange={(event) => {
                dispatch({ type: 'field', name: 'file', value: event.target.value })
              }}
            />
          </label>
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
        dispatch={dispatch}
      />
    </>
  )
}

const root = document.querySelector('#root')
if (root) createRoot(root).render(<Panel />)
