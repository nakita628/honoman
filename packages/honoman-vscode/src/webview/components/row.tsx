import type { ChangeEvent } from 'react'
import { memo, useCallback } from 'react'

import type { Pair } from '../../types/index.js'
import type { Table } from '../state.js'

export type RowHandlers = {
  /** A key (`column` 0) or a value (`column` 1) was typed. */
  readonly onCellChange: (table: Table, index: number, column: 0 | 1, text: string) => void
  readonly onRemove: (table: Table, index: number) => void
}

type Props = RowHandlers & {
  readonly table: Table
  readonly index: number
  readonly pair: Pair
}

function RowView({ table, index, pair: [key, value], onCellChange, onRemove }: Props) {
  const handleKeyChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onCellChange(table, index, 0, event.target.value)
    },
    [onCellChange, table, index],
  )
  const handleValueChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onCellChange(table, index, 1, event.target.value)
    },
    [onCellChange, table, index],
  )
  const handleRemove = useCallback(() => {
    onRemove(table, index)
  }, [onRemove, table, index])
  return (
    <div className="row">
      <input
        aria-label="Key"
        placeholder="Key"
        spellCheck={false}
        value={key}
        onChange={handleKeyChange}
      />
      <input
        aria-label="Value"
        placeholder="Value"
        spellCheck={false}
        value={value}
        onChange={handleValueChange}
      />
      <button type="button" aria-label="Remove" title="Remove" onClick={handleRemove}>
        ×
      </button>
    </div>
  )
}

/**
 * A row of a key and value table. A key typed in one row gives that row a new pair and
 * leaves the pairs of the others as they were, so no other row is drawn again.
 */
export const Row = memo(RowView)
