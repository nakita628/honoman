import type { ReactNode } from 'react'
import { memo } from 'react'

type Props = {
  /** The editor of the Body, which is not this component's to make: it acts on the page. */
  readonly editor: ReactNode
  readonly error: string
  readonly onFormat: () => void
}

function BodyPaneView({ editor, error, onFormat }: Props) {
  return (
    <>
      {editor}
      <div className="tools">
        <button type="button" className="secondary" onClick={onFormat}>
          Format JSON
        </button>
        <span className="hint error">{error}</span>
      </div>
    </>
  )
}

/** The Body of the request: its editor, and what is under it. */
export const BodyPane = memo(BodyPaneView)
