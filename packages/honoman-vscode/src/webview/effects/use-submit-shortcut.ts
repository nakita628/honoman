import type { RefObject } from 'react'
import { useEffect } from 'react'

/**
 * Sends `form` on Ctrl+Enter, from anywhere on the page. In the capture phase: the editor of
 * the Body would take the key as a new line.
 */
export function useSubmitShortcut(form: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      form.current?.requestSubmit()
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [form])
}
