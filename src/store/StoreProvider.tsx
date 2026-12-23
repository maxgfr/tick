import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { todayInZone } from '../engine/meeting.ts'
import type { Action } from './actions.ts'
import { DispatchContext, PersistedContext, StateContext, UndoContext } from './context.ts'
import { mergeSlices } from './merge.ts'
import { loadState, serialize, STORAGE_KEY } from './persist.ts'
import { reducer } from './reducer.ts'
import type { AppState } from './types.ts'
import { outdates, undoFor, type Undo } from './undo.ts'

const localZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** Null when there is nothing, or when the browser blocks storage altogether. */
const read = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEY)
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
    return { raw, state: forgetPastDay(loadState(raw, localZone())) }
  })
  const [state, rawDispatch] = useReducer(reducer, boot.state)
  const [undo, setUndo] = useState<Undo | null>(null)
  const [persisted, setPersisted] = useState(true)

  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  /** What is in storage, as text and as state, as far as this tab knows. */
  const shared = useRef(boot)

  /**
   * Takes in what another tab saved, then writes what this one changed.
   *
   * When the write fails the timers still run; they just do not persist — and
   * the shell says so. The quota is shared with every other site of
   * maxgfr.github.io, so another app can fill it without tick doing anything.
   */
  const sync = useCallback((): void => {
    const raw = read()
    const mine = stateRef.current
    const base = shared.current.state
    const changed = (Object.keys(mine) as (keyof AppState)[]).some((key) => mine[key] !== base[key])

    let next = mine
    if (raw !== null && raw !== shared.current.raw) {
      const theirs = loadState(raw, localZone())
      next = mergeSlices(base, mine, theirs)
      stateRef.current = next
      shared.current = { raw, state: theirs }
      rawDispatch({ type: 'state/sync', base, theirs })
      setUndo(null)
    }

    if (!changed && raw !== null) return
    try {
      const text = serialize(next)
      localStorage.setItem(STORAGE_KEY, text)
      shared.current = { raw: text, state: next }
      setPersisted(true)
    } catch {
      setPersisted(false)
    }
  }, [])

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

  const dispatch = useCallback((action: Action): void => {
    const offer = undoFor(stateRef.current, action)
    setUndo((current) => offer ?? (current !== null && outdates(action, current) ? null : current))
    rawDispatch(action)
  }, [])

  const undoValue = useMemo(() => ({ undo, dismiss: () => setUndo(null) }), [undo])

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
