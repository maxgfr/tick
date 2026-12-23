import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayInZone } from '../engine/meeting.ts'
import { makeId } from '../lib/id.ts'
import type { Action } from './actions.ts'
import { DispatchContext, PersistedContext, StateContext, UndoContext } from './context.ts'
import { same } from './merge.ts'
import { ANCESTRY_KEY, loadState, REVISION_KEY, serialize, STORAGE_KEY } from './persist.ts'
import { reducer } from './reducer.ts'
import { readAncestry, takeIn, type Ancestry, type Stored } from './shared.ts'
import type { AppState } from './types.ts'
import { overfills, undoLabel, undone, type Undo } from './undo.ts'

const localZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** Null when there is nothing, or when the browser blocks storage altogether. */
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const look = (): Stored => ({ raw: read(STORAGE_KEY), revision: read(REVISION_KEY) })
const load = (raw: string | null): AppState => loadState(raw, localZone())

/** A meeting day pinned in an earlier visit is over: start from today again. */
const forgetPastDay = (state: AppState): AppState => {
  const { day, ...meeting } = state.meeting
  const zone = meeting.participants[0]?.zoneId ?? 'UTC'
  if (day === undefined || day >= todayInZone(zone, Date.now())) return state
  return { ...state, meeting }
}

/** What was left behind, with what a version without revisions did meanwhile. */
const start = () => {
  const fresh = (raw: string | null): AppState => forgetPastDay(load(raw))
  const stored = look()
  const isOlder = stored.revision === null
  const ancestry: Ancestry = (stored.raw === null ? null : readAncestry(read(ANCESTRY_KEY))) ?? {
    ...stored,
    older: isOlder ? (stored.raw ?? serialize(fresh(null))) : null,
  }
  const raw = ancestry.revision === stored.revision ? ancestry.raw : stored.raw
  const known = fresh(raw)
  return {
    ancestry,
    isOlder,
    // As if this tab had been there all along: the first `sync` does the rest.
    shared: { raw, revision: stored.revision, state: known },
    state: takeIn(known, known, stored, ancestry, fresh).state,
  }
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
  const [boot] = useState(start)
  const [state, setState] = useState(boot.state)
  const [undo, setUndo] = useState<Undo | null>(null)
  const [persisted, setPersisted] = useState(true)

  /** The state as of the last action, rendered or not. */
  const latest = useRef(boot.state)
  /** What is in storage, as text and as state, as far as this tab knows. */
  const shared = useRef(boot.shared)
  /** Whether the last write was one without a revision: see `takeIn`. */
  const unanswered = useRef(boot.isOlder)
  /** After "Clear all data" nothing may be left of it, here or beside it. */
  const cleared = useRef(false)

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
    const stored = look()
    const left = readAncestry(read(ANCESTRY_KEY))
    const ancestry = left ?? boot.ancestry
    let { older } = ancestry

    const known = shared.current
    if (stored.raw !== null && (stored.raw !== known.raw || stored.revision !== known.revision)) {
      const taken = takeIn(known.state, latest.current, stored, ancestry, load)
      if (taken.unstamped) {
        older = stored.raw
        unanswered.current = true
      }
      shared.current = { ...stored, state: load(stored.raw) }
      show(taken.state)
    }

    const next = latest.current
    if (stored.raw === null || unanswered.current || !same(next, shared.current.state)) {
      try {
        const raw = serialize(next)
        const revision = makeId()
        // First, so that whoever sees the state change also sees who changed it.
        localStorage.setItem(REVISION_KEY, revision)
        shared.current = { ...shared.current, revision }
        localStorage.setItem(STORAGE_KEY, raw)
        shared.current = { raw, revision, state: next }
        unanswered.current = false
        setPersisted(true)
      } catch {
        setPersisted(false)
        return
      }
    }

    // Last, because it describes the other two. Another tab may have saved
    // from a version that does not write it.
    const { raw, revision } = shared.current
    if (cleared.current) older = null
    if (raw === left?.raw && revision === left?.revision && older === left?.older) return
    try {
      localStorage.setItem(ANCESTRY_KEY, JSON.stringify({ raw, revision, older }))
      cleared.current = false
    } catch {
      // The state itself is saved, and that is what `persisted` is about.
    }
  }, [show, boot])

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
      if (label !== null) {
        setUndo((offer) =>
          // The room it asked for: the offer that was refused can be taken now.
          offer?.refused && action.type === 'meeting/participant/remove'
            ? { label: offer.label, before: offer.before, after: offer.after }
            : { label, before, after },
        )
      }
      if (action.type === 'state/clear') {
        setUndo(null)
        cleared.current = true
      }
    },
    [show],
  )

  const undoValue = useMemo(
    () => ({
      undo,
      take: () => {
        if (undo === null) return
        const next = undone(undo, latest.current)
        if (overfills(latest.current, next)) {
          setUndo({ ...undo, refused: true })
          return
        }
        show(next)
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
