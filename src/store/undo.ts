import { formatClock } from '../engine/duration.ts'
import { cityOf } from '../engine/meeting.ts'
import type { Action } from './actions.ts'
import type { AppState } from './types.ts'

/** What was just taken away, and the slices that bring it back. */
export interface Undo {
  label: string
  slices: Partial<AppState>
}

/**
 * The offer an action makes. Null for one that takes nothing away.
 *
 * Every one of these is a single tap, often on a small cross beside the button
 * people meant to press.
 */
export function undoFor(state: AppState, action: Action): Undo | null {
  const { countdown, stopwatch, interval, world, meeting, alarms } = state
  switch (action.type) {
    case 'countdown/remove': {
      const timer = countdown.timers.find(({ id }) => id === action.id)
      return timer === undefined ? null : { label: `Removed ${timer.label}`, slices: { countdown } }
    }
    case 'countdown/preset/remove': {
      const preset = countdown.presets.find(({ id }) => id === action.id)
      return preset === undefined
        ? null
        : { label: `Removed ${preset.label}`, slices: { countdown } }
    }
    case 'countdown/recent/remove':
      return { label: `Forgot ${formatClock(action.durationMs)}`, slices: { countdown } }
    case 'stopwatch/reset':
      return { label: 'Stopwatch reset', slices: { stopwatch } }
    case 'interval/reset':
      return { label: 'Workout reset', slices: { interval } }
    case 'world/remove':
      return { label: `Removed ${cityOf(action.zoneId)}`, slices: { world } }
    case 'meeting/participant/remove': {
      const person = meeting.participants.find(({ id }) => id === action.id)
      return person === undefined
        ? null
        : { label: `Removed ${person.label.trim() || cityOf(person.zoneId)}`, slices: { meeting } }
    }
    case 'meeting/replace':
      return { label: 'Your meeting was replaced', slices: { meeting } }
    case 'alarm/remove': {
      const alarm = alarms.alarms.find(({ id }) => id === action.id)
      return alarm === undefined ? null : { label: `Removed ${alarm.time}`, slices: { alarms } }
    }
    case 'state/replace':
      return { label: 'Your data was replaced', slices: state }
    default:
      return null
  }
}

/** True when the offer would now undo more than it says. */
export const outdates = (action: Action, undo: Undo): boolean => {
  // The app says this one itself, whatever the user is doing.
  if (action.type === 'countdown/fired') return false
  const topic = action.type.split('/')[0]
  return topic === 'state' || (topic === 'alarm' ? 'alarms' : (topic ?? '')) in undo.slices
}
