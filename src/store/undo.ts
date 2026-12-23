import { formatClock } from '../engine/duration.ts'
import { cityOf, MAX_PARTICIPANTS } from '../engine/meeting.ts'
import type { Action } from './actions.ts'
import { mergeStates } from './merge.ts'
import type { AppState } from './types.ts'

/** What was just taken away: the state before and after, and a name for it. */
export interface Undo {
  label: string
  before: AppState
  after: AppState
  /** It was asked for and could not be done: the table is full. */
  refused?: true
}

/** What ringing leaves on a timer or an alarm. Nobody edits these. */
const RINGING = new Set(['firedAt', 'silencedAt', 'lastRangAt', 'snoozedUntil'])

/** `entries` with the marks of ringing they have in `now`. */
const rung = <T extends { id: string }>(entries: readonly T[], now: readonly T[]): T[] =>
  entries.map((entry) => {
    const other = now.find(({ id }) => id === entry.id)
    if (other === undefined) return entry
    const isMark = ([key]: [string, unknown]): boolean => RINGING.has(key)
    return Object.fromEntries([
      ...Object.entries(entry).filter((field) => !isMark(field)),
      ...Object.entries(other).filter(isMark),
    ]) as unknown as T
  })

/**
 * `state` without what that one action did. Everything else stays as it is.
 *
 * A timer that rang in the meantime was not changed by anyone: that must not
 * keep an older one from coming back, and one that has rung does not ring again.
 */
export const undone = ({ before, after }: Undo, state: AppState): AppState => {
  const { countdown, alarms } = after
  const since: AppState = {
    ...after,
    countdown: { ...countdown, timers: rung(countdown.timers, state.countdown.timers) },
    alarms: { alarms: rung(alarms.alarms, state.alarms.alarms) },
  }
  const back = mergeStates(after, since, before, { yields: true })
  return mergeStates(since, back, state, { yields: true })
}

/** Whether going from one state to the other seats more people than there is room for. */
export const overfills = (from: AppState, to: AppState): boolean =>
  to.meeting.participants.length > Math.max(MAX_PARTICIPANTS, from.meeting.participants.length)

/**
 * What to call an action that takes something away. Null for any other.
 *
 * Every one of these is a single tap, often on a small cross beside the button
 * people meant to press.
 */
export function undoLabel(state: AppState, action: Action): string | null {
  const { countdown, meeting, alarms } = state
  const removed = (name: string | undefined): string | null =>
    name === undefined ? null : `Removed ${name}`

  switch (action.type) {
    case 'countdown/remove':
      return removed(countdown.timers.find(({ id }) => id === action.id)?.label)
    case 'countdown/preset/remove':
      return removed(countdown.presets.find(({ id }) => id === action.id)?.label)
    case 'countdown/recent/remove':
      return `Forgot ${formatClock(action.durationMs)}`
    case 'stopwatch/reset':
      return 'Stopwatch reset'
    case 'interval/reset':
      return 'Workout reset'
    case 'world/remove':
      return removed(cityOf(action.zoneId))
    case 'meeting/participant/remove': {
      const person = meeting.participants.find(({ id }) => id === action.id)
      return removed(person && (person.label.trim() || cityOf(person.zoneId)))
    }
    case 'meeting/replace':
      return 'Your meeting was replaced'
    case 'alarm/remove':
      return removed(alarms.alarms.find(({ id }) => id === action.id)?.time)
    case 'state/replace':
      return 'Your data was replaced'
    default:
      return null
  }
}
