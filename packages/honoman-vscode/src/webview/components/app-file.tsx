import type { ChangeEvent } from 'react'
import { memo, useCallback } from 'react'

type Props = {
  readonly file: string
  readonly onChange: (file: string) => void
}

function AppFileView({ file, onChange }: Props) {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value)
    },
    [onChange],
  )
  return (
    <label className="field">
      <span className="hint">The Hono app file (the last argument of hono request)</span>
      <input
        placeholder="src/api/index.ts"
        spellCheck={false}
        value={file}
        onChange={handleChange}
      />
    </label>
  )
}

/** The Hono app file the request is sent to. */
export const AppFile = memo(AppFileView)
