import { memo } from 'react'

import type { Pair } from '../../types/index.js'
import type { Table } from '../state.js'
import type { RowHandlers } from './row.js'
import { Row } from './row.js'

type Props = RowHandlers & {
  readonly table: Table
  readonly rows: readonly Pair[]
}

function PairsView({ table, rows, onCellChange, onRemove }: Props) {
  return (
    <div className="kv">
      {rows.map((pair, index) => (
        <Row
          // oxlint-disable-next-line react/no-array-index-key -- a row has nothing of its own to tell it by: its place is what it is
          key={index}
          table={table}
          index={index}
          pair={pair}
          onCellChange={onCellChange}
          onRemove={onRemove}
        />
      ))}
    </div>
  )
}

/** A key and value table. */
export const Pairs = memo(PairsView)
