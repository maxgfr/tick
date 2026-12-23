import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/**
 * Keyboard focus for something that covers the page: it moves in, Tab stays
 * in, and it returns to where it was. The container takes the focus rather
 * than its first button, so that a key already on its way cannot press it.
 */
export function useDialogFocus<T extends HTMLElement>(open = true): RefObject<T | null> {
  const ref = useRef<T>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!open || dialog === null) return
    const before = document.activeElement
    dialog.tabIndex = -1
    dialog.focus()

    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab') return
      const stops = [...dialog.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')]
      const at = stops.indexOf(document.activeElement as HTMLElement)
      const next = event.shiftKey ? (at <= 0 ? stops.length : at) - 1 : (at + 1) % stops.length
      event.preventDefault()
      stops[next]?.focus()
    }
    dialog.addEventListener('keydown', onKey)
    return () => {
      dialog.removeEventListener('keydown', onKey)
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [open])

  return ref
}
