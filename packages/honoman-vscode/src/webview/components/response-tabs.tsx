import { memo } from 'react'

import type { RunResult } from '../../types/index.js'
import type { ResponseTab } from '../state.js'
import { responseCount } from '../state.js'
import { Tab } from './tab.js'

const TABS: readonly (readonly [name: ResponseTab, label: string])[] = [
  ['body', 'Body'],
  ['headers', 'Headers'],
]

type Props = {
  readonly tab: ResponseTab
  readonly result: RunResult | undefined
  readonly onSelect: (tab: ResponseTab) => void
}

function ResponseTabsView({ tab, result, onSelect }: Props) {
  return (
    <div className="tabs">
      {TABS.map(([name, label]) => (
        <Tab
          key={name}
          name={name}
          label={label}
          count={responseCount(result, name)}
          active={tab === name}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

/** The tabs of the response. */
export const ResponseTabs = memo(ResponseTabsView)
