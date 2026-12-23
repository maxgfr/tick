import { formatClock } from '../engine/duration.ts'
import { cityOf } from '../engine/meeting.ts'
import type { Action } from './actions.ts'
import { mergeStates } from './merge.ts'
import type { AppState } from './types.ts'

/** What was just taken away: the state before and after, and a name for it. */
export interface Undo {
  label: string
  before: AppState
  after: AppState
}

/** `state` without what that one action did. Everything else stays as it is. */
export const undone = ({ before, after }: Undo, state: AppState): AppState =>
  mergeStates(after, before, state, { yields: true })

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
