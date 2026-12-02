import { useEffect, useRef } from 'react'

import type { Output } from '../../types/index.js'
import { shownBody } from '../state.js'
import { mountViewer } from './codemirror.js'

/** The viewer of a response: a CodeMirror editor, kept showing `response`. */
export function Viewer({ response }: { readonly response: Output | undefined }) {
  const element = useRef<HTMLDivElement>(null)
  const viewer = useRef<ReturnType<typeof mountViewer>>(undefined)

  useEffect(() => {
    if (!element.current) return undefined
    const mounted = mountViewer(element.current)
    viewer.current = mounted
    return () => {
      mounted.destroy()
      viewer.current = undefined
    }
  }, [])

  useEffect(() => {
    if (response) viewer.current?.show(shownBody(response.body), response.lang)
  }, [response])

  return <div ref={element} hidden={!response} />
}
