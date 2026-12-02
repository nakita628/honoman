import type { ChangeEvent } from 'react'
import { memo, useCallback } from 'react'
import { getExamples } from 'valibot'

import { FormSchema } from '../../schema/index.js'

// Every HTTP method: the examples the schema of the form gives for it.
const METHODS: readonly string[] = getExamples(FormSchema.entries.method)

type Props = {
  readonly method: string
  readonly path: string
  readonly busy: boolean
  readonly onMethodChange: (method: string) => void
  readonly onPathChange: (path: string) => void
  /** Path was left: a `?a=1` typed into it moves to the Query table. */
  readonly onPathBlur: () => void
}

function BarView({ method, path, busy, onMethodChange, onPathChange, onPathBlur }: Props) {
  const handleMethodChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      onMethodChange(event.target.value)
    },
    [onMethodChange],
  )
  const handlePathChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onPathChange(event.target.value)
    },
    [onPathChange],
  )
  return (
    <div className="bar">
      <select aria-label="Method" value={method} onChange={handleMethodChange}>
        {METHODS.map((name) => (
          <option key={name}>{name}</option>
        ))}
        {/* A method the command has that is none of the above. */}
        {!METHODS.includes(method) && <option>{method}</option>}
      </select>
      <input
        aria-label="Path"
        placeholder="/api/todos"
        spellCheck={false}
        value={path}
        onChange={handlePathChange}
        onBlur={onPathBlur}
      />
      <button className="primary" type="submit" disabled={busy}>
        {busy ? 'Sending…' : 'Send'}
      </button>
    </div>
  )
}

/** The top row: Method, Path and Send. */
export const Bar = memo(BarView)
