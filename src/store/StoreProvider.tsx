import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayInZone } from '../engine/meeting.ts'
import { makeId } from '../lib/id.ts'
import type { Action } from './actions.ts'
import { DispatchContext, PersistedContext, StateContext, UndoContext } from './context.ts'
import { mergeStates, same } from './merge.ts'
import { loadState, REVISION_KEY, serialize, STORAGE_KEY } from './persist.ts'
import { reducer } from './reducer.ts'
import type { AppState } from './types.ts'
import { undoLabel, undone, type Undo } from './undo.ts'

const localZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** Null when there is nothing, or when the browser blocks storage altogether. */
const read = (key = STORAGE_KEY): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** A meeting day pinned in an earlier visit is over: start from today again. */
const forgetPastDay = (state: AppState): AppState => {
  const { day, ...meeting } = state.meeting
  const zone = meeting.participants[0]?.zoneId ?? 'UTC'
  if (day === undefined || day >= todayInZone(zone, Date.now())) return state
  return { ...state, meeting }
}

/**
 * State with exactly one job between renders: survive. Debounced writes keep
 * typing cheap; the pagehide flush means a closed tab has already saved.
 *
 * Several tabs share one key. Each remembers the state it last saw there and
 * writes only its own changes on top of what is there now — a tab left open
 * since yesterday used to put yesterday back when it was closed.
 */
export function StoreProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [boot] = useState(() => {
    const raw = read()
    const state = forgetPastDay(loadState(raw, localZone()))
    return { raw, revision: read(REVISION_KEY), state }
  })
  const [state, setState] = useState(boot.state)
  const [undo, setUndo] = useState<Undo | null>(null)
  const [persisted, setPersisted] = useState(true)

  /** The state as of the last action, rendered or not. */
  const latest = useRef(boot.state)
  /** What is in storage, as text and as state, as far as this tab knows. */
  const shared = useRef(boot)
  /**
   * The last state seen from a version that knows no revisions, at first the
   * one this tab opened. Such a version writes over everything without looking,
   * so its changes start from there and not from what this tab saved since.
   */
  const fromOlder = useRef(boot.state)

  const show = useCallback((next: AppState): void => {
    latest.current = next
    setState(next)
    // An offer that would bring nothing back is over.
    setUndo((offer) => (offer !== null && same(undone(offer, next), next) ? null : offer))
  }, [])

  /**
   * Takes in what another tab saved, then writes what this one changed.
   *
   * When the write fails the timers still run; they just do not persist — and
   * the shell says so. The quota is shared with every other site of
   * maxgfr.github.io, so another app can fill it without tick doing anything.
   */
  const sync = useCallback((): void => {
    const raw = read()
    const known = shared.current
    if (raw !== null && raw !== known.raw) {
      const theirs = loadState(raw, localZone())
      const revision = read(REVISION_KEY)
      const isOlder = revision === known.revision
      const base = isOlder ? fromOlder.current : known.state
      if (isOlder) fromOlder.current = theirs
      shared.current = { raw, revision, state: theirs }
      show(mergeStates(base, latest.current, theirs))
    }

    const next = latest.current
    if (raw !== null && same(next, shared.current.state)) return
    try {
      const text = serialize(next)
      const revision = makeId()
      // First, so that whoever sees the state change also sees who changed it.
      localStorage.setItem(REVISION_KEY, revision)
      shared.current = { ...shared.current, revision }
      localStorage.setItem(STORAGE_KEY, text)
      shared.current = { raw: text, revision, state: next }
      setPersisted(true)
    } catch {
      setPersisted(false)
    }
  }, [show])

  useEffect(() => {
    const id = setTimeout(sync, 150)
    return () => clearTimeout(id)
  }, [state, sync])

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key === STORAGE_KEY && event.newValue !== null) sync()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pagehide', sync)
    // A phone can stop a hidden page without another word.
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pagehide', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [sync])

  const dispatch = useCallback(
    (action: Action): void => {
      const before = latest.current
      const after = reducer(before, action)
      if (after === before) return
      show(after)
      const label = undoLabel(before, action)
      if (label !== null) setUndo({ label, before, after })
      else if (action.type === 'state/clear') setUndo(null)
    },
    [show],
  )

  const undoValue = useMemo(
    () => ({
      undo,
      take: () => {
        if (undo !== null) show(undone(undo, latest.current))
        setUndo(null)
      },
      dismiss: () => setUndo(null),
    }),
    [undo, show],
  )

  return (
    <StateContext value={state}>
      <DispatchContext value={dispatch}>
        <PersistedContext value={persisted}>
          <UndoContext value={undoValue}>{children}</UndoContext>
        </PersistedContext>
      </DispatchContext>
    </StateContext>
  )
}
