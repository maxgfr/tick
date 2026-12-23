import { useEffect, useRef } from 'react'
import { Button } from '../../components/Button.tsx'
import { MAX_PARTICIPANTS } from '../../engine/meeting.ts'
import { useUndo } from '../../store/context.ts'

/**
 * The way back from a removal. It stays until it is used, closed, or left with
 * nothing to bring back: nobody has to be quick.
 */
export function UndoBar({ desktop }: { desktop: boolean }) {
  const { undo, take, dismiss } = useUndo()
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
          {undo.refused ? (
            <p className="min-w-0 text-sm">
              {`Not undone: a meeting has room for ${String(MAX_PARTICIPANTS)} people. Remove one, then press Undo again.`}
            </p>
          ) : (
            <p className="min-w-0 truncate text-sm">{undo.label}</p>
          )}
          <Button variant="primary" onClick={take}>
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
