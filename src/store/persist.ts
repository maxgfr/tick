/**
 * State persistence.
 *
 * localStorage, one key, the whole app state. Save is debounced and flushed
 * on pagehide by the provider; this module only knows how to serialize and —
 * more importantly — how to load without ever throwing: corrupted or older
 * storage degrades to defaults slice by slice, never to a blank screen.
 */
import { defaultState } from './reducer.ts'
import { isRecord, sanitize } from './sanitize.ts'
import type { AppState } from './types.ts'

export const STORAGE_KEY = 'tick:state:v1'
/** New with every write. A version of tick that does not know it leaves it as it was. */
export const REVISION_KEY = 'tick:state:v1:revision'
/** See `shared.ts`. No version needs it to read the state. */
export const ANCESTRY_KEY = 'tick:state:v1:ancestry'

export function serialize(state: AppState): string {
  return JSON.stringify(state)
}

/**
 * What each slice must look like before it is allowed to replace a default.
 *
 * `typeof value === 'object'` on its own is not a shape check: it accepts
 * `{}`, and it accepts arrays. A backup holding `{"countdown":{}}` was adopted
 * verbatim, `timers.some(...)` threw on undefined, and with the bad state
 * already written to localStorage the reload did it again — a permanent white
 * screen from a file the import dialog invited the user to pick.
 *
 * These guards are deliberately shallow, so that a slice from an older build is
 * never thrown away whole; `sanitize` then checks the entries one by one.
 */
const SLICE_GUARDS: Record<Exclude<keyof AppState, 'version'>, (value: unknown) => boolean> = {
  settings: isRecord,
  countdown: (v) => isRecord(v) && Array.isArray(v.timers) && Array.isArray(v.presets),
  stopwatch: (v) => isRecord(v) && typeof v.accumulatedMs === 'number' && Array.isArray(v.laps),
  interval: (v) => isRecord(v) && isRecord(v.config),
  metronome: (v) => isRecord(v) && typeof v.bpm === 'number' && typeof v.beatsPerBar === 'number',
  world: (v) => isRecord(v) && Array.isArray(v.zoneIds),
  meeting: (v) => isRecord(v) && Array.isArray(v.participants) && typeof v.durationMin === 'number',
  alarms: (v) => isRecord(v) && Array.isArray(v.alarms),
}

/**
 * Merge rules, per top-level slice: a stored slice wins only if it still has
 * the shape the app reads; anything missing or malformed falls back to the
 * default. Unknown top-level fields are dropped — the state is exactly what
 * AppState says.
 */
export function loadState(raw: string | null, localZone: string): AppState {
  const fallback = defaultState(localZone)
  if (raw === null || raw === '') return fallback

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return fallback
  }
  return isRecord(data) ? adopt(data, fallback) : fallback
}

/** `unread` hears of every slice and entry that could not be taken over. */
function adopt(
  data: Record<string, unknown>,
  fallback: AppState,
  unread?: (what: string) => void,
): AppState {
  const merged: AppState = { ...fallback }
  for (const key of Object.keys(fallback) as (keyof AppState)[]) {
    // The version field is a literal, not a slice — it stays at whatever the
    // code understands.
    if (key === 'version') continue
    const value = data[key]
    if (!SLICE_GUARDS[key](value)) {
      if (value !== undefined) unread?.(key)
      continue
    }
    ;(merged as unknown as Record<string, unknown>)[key] = value
  }

  // Every slice tolerates missing keys: an older build simply had fewer of
  // them. Without this, adding one field to a slice silently ships
  // `undefined` to whatever reads it — the whole class of migration bug that
  // shape-checking above cannot see, because the slice is well-formed for the
  // version that wrote it.
  for (const key of Object.keys(fallback) as (keyof AppState)[]) {
    if (key === 'version') continue
    const value = merged[key]
    if (!Array.isArray(value) && typeof value === 'object' && value !== null) {
      ;(merged as unknown as Record<string, unknown>)[key] = {
        ...(fallback[key] as object),
        ...value,
      }
    }
  }
  return sanitize(merged, fallback, unread)
}

const PLURALS: Record<string, string> = { person: 'people', city: 'cities' }

export interface Backup {
  state: AppState
  /** What the file holds and tick cannot read, counted: "2 timers", "1 alarm". */
  unread: string[]
}

/**
 * What importing a file would lead to, or null when it is not a backup:
 * `loadState` answers any JSON with a usable state, which for `package.json` is
 * the default one, and importing it erased everything.
 *
 * What the file does not speak of stays as it is in `current`. A backup from an
 * older version has no alarms because there were none to have, and that is no
 * reason to remove the ones there are.
 */
export function readBackup(data: unknown, current: AppState, localZone: string): Backup | null {
  if (!isRecord(data)) return null
  if (!SLICE_GUARDS.countdown(data.countdown) || !SLICE_GUARDS.settings(data.settings)) return null

  // Only what a slice always has: the start of a stopwatch that runs now must
  // not end up in one that was saved paused.
  const defaults = defaultState(localZone)
  const kept = Object.fromEntries(
    Object.entries(defaults).map(([key, slice]) => {
      const now = current[key as keyof AppState]
      if (data[key] === undefined || !isRecord(slice)) return [key, now]
      const always = Object.entries(now).filter(([field]) => Object.hasOwn(slice, field))
      return [key, Object.fromEntries(always)]
    }),
  ) as unknown as AppState

  const counts = new Map<string, number>()
  const state = adopt(data, kept, (what) => counts.set(what, (counts.get(what) ?? 0) + 1))
  return {
    state,
    unread: Array.from(counts, ([what, count]) => {
      if (what in defaults) return `the ${what} part`
      return `${String(count)} ${count === 1 ? what : (PLURALS[what] ?? `${what}s`)}`
    }),
  }
}
