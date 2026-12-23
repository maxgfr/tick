import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '../../components/Button.tsx'

/**
 * Registers the service worker — what makes tick open without a network — and
 * says when a new version waits. It never reloads by itself: a running timer
 * survives a reload, a duration being typed does not.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center px-4 pt-[calc(0.5rem+env(safe-area-inset-top))]"
    >
      {needRefresh && (
        <div
          className="pointer-events-auto flex items-center gap-2 rounded-xs border py-2 pr-2 pl-4"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--accent)',
            color: 'var(--ink)',
          }}
        >
          <p className="text-sm">A new version is ready.</p>
          <Button variant="primary" onClick={() => void updateServiceWorker(true)}>
            Reload
          </Button>
          <Button onClick={() => setNeedRefresh(false)}>Later</Button>
        </div>
      )}
    </div>
  )
}
