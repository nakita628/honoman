import { memo } from 'react'

import type { Pair } from '../../types/index.js'
import type { RequestTab } from '../state.js'
import { requestCount } from '../state.js'
import { Tab } from './tab.js'

const TABS: readonly (readonly [name: RequestTab, label: string])[] = [
  ['query', 'Query'],
  ['headers', 'Headers'],
  ['body', 'Body'],
  ['app', 'App'],
]

type Props = {
  readonly tab: RequestTab
  readonly query: readonly Pair[]
  readonly headers: readonly Pair[]
  readonly hasBody: boolean
  readonly onSelect: (tab: RequestTab) => void
}

function RequestTabsView(props: Props) {
  return (
    <div className="tabs">
      {TABS.map(([name, label]) => (
        <Tab
          key={name}
          name={name}
          label={label}
          count={requestCount(props, name)}
          active={props.tab === name}
          onSelect={props.onSelect}
        />
      ))}
    </div>
  )
}

/** The tabs of the request. */
export const RequestTabs = memo(RequestTabsView)
