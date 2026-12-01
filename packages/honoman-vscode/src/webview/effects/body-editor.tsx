import type { Ref } from 'react'
import { useEffect, useImperativeHandle, useRef } from 'react'

import type { Form } from '../../types/index.js'
import { mountBody } from './codemirror.js'

/** The text of the Body, which the editor holds: read when the form is sent, set by Format. */
export type BodyHandle = {
  readonly text: () => string
  readonly setText: (text: string) => void
}

type Props = {
  readonly ref: Ref<BodyHandle>
  /** The form that was loaded: the editor starts again from its Body each time one is. */
  readonly loaded: Form | undefined
  /** A JSON response, whose property names the editor completes. */
  readonly completions: string | undefined
  /** The text changed: whether there is any. */
  readonly onChange: (filled: boolean) => void
}

/**
 * The editor of the Body: a CodeMirror editor. Its text is not in the state, so a key typed
 * here draws nothing of the panel again.
 */
export function BodyEditor({ ref, loaded, completions, onChange }: Props) {
  const element = useRef<HTMLDivElement>(null)
  const editor = useRef<ReturnType<typeof mountBody>>(undefined)

  useEffect(() => {
    if (!element.current) return undefined
    const mounted = mountBody(element.current, onChange)
    editor.current = mounted
    return () => {
      mounted.destroy()
      editor.current = undefined
    }
  }, [onChange])

  useEffect(() => {
    if (loaded) editor.current?.set(loaded.body)
  }, [loaded])

  useEffect(() => {
    if (completions !== undefined) editor.current?.suggest(completions)
  }, [completions])

  useImperativeHandle(
    ref,
    () => ({
      text: () => editor.current?.get() ?? '',
      setText: (text) => editor.current?.set(text),
    }),
    [],
  )

  return <div ref={element} aria-label="Body" />
}
