import { useEffect, useRef } from 'react'
import { Button } from '../../components/Button.tsx'
import { useDispatch, useUndo } from '../../store/context.ts'

/**
 * The way back from a removal. It stays until it is used, closed, or made
 * stale by the next change to the same thing: nobody has to be quick.
 */
export function UndoBar({ desktop }: { desktop: boolean }) {
  const { undo, dismiss } = useUndo()
  const dispatch = useDispatch()
  const bar = useRef<HTMLDivElement>(null)

  // The button that was pressed is usually gone with what it removed, and the
  // keyboard would start again from the top of the page.
  useEffect(() => {
    if (undo !== null && document.activeElement === document.body) {
      bar.current?.querySelector('button')?.focus()
    }
  }, [undo])

  return (
    <div
      ref={bar}
      aria-live="polite"
      className={`fixed inset-x-0 z-20 flex justify-center px-4 ${
        desktop ? 'bottom-4 pl-56' : 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))]'
      } pointer-events-none`}
    >
      {undo !== null && (
        <div
          className="pointer-events-auto flex max-w-full items-center gap-2 rounded-xs border py-2 pr-2 pl-4"
          style={{ background: 'var(--surface)', borderColor: 'var(--accent)' }}
        >
          <p className="min-w-0 truncate text-sm">{undo.label}</p>
          <Button
            variant="primary"
            onClick={() => {
              dispatch({ type: 'state/restore', slices: undo.slices })
              dismiss()
            }}
          >
            Undo
          </Button>
          <Button variant="danger" ariaLabel="Close" title="Close" onClick={dismiss}>
            ×
          </Button>
        </div>
      )}
    </div>
  )
}
