import type { ReactNode } from 'react'
import { memo, useCallback } from 'react'

import type { RunResult } from '../../types/index.js'
import type { ResponseTab } from '../state.js'
import { headersOf, statusClass, statusOf } from '../state.js'
import { ResponseTabs } from './response-tabs.js'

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

type Props = {
  readonly result: RunResult | undefined
  readonly busy: boolean
  readonly tab: ResponseTab
  /** The viewer of the body, which is not this component's to make: it acts on the page. */
  readonly viewer: ReactNode
  readonly onSelectTab: (tab: ResponseTab) => void
  readonly onCopy: (text: string) => void
}

function ResponseView({ result, busy, tab, viewer, onSelectTab, onCopy }: Props) {
  const status = statusOf(result)
  const headers = headersOf(result)
  const handleCopy = useCallback(() => {
    if (result) onCopy(result.response.body)
  }, [onCopy, result])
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
        {result && (
          <button type="button" className="secondary" onClick={handleCopy}>
            Copy
          </button>
        )}
      </div>
      <ResponseTabs tab={tab} result={result} onSelect={onSelectTab} />
      <div className="pane" hidden={tab !== 'body'}>
        {!result && <p className="hint">Press Send to see the response here.</p>}
        {viewer}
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
}

/** The response of the last run: its status, its body and its headers. */
export const Response = memo(ResponseView)
