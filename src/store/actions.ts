import type { IntervalConfig } from '../engine/intervals.ts'
import type { MeetingParticipant } from '../engine/meeting.ts'
import type { AppState, SettingsState, Theme } from './types.ts'

/**
 * Every action that can change app state. Time-dependent actions carry their
 * own `now` — the reducer stays pure and the tests need no clock.
 */
export type Action =
  | { type: 'countdown/add'; label: string; durationMs: number; now: number }
  | { type: 'countdown/remove'; id: string }
  | { type: 'countdown/start'; id: string; now: number }
  | { type: 'countdown/pause'; id: string; now: number }
  | { type: 'countdown/resume'; id: string; now: number }
  | { type: 'countdown/restart'; id: string; now: number }
  | { type: 'countdown/fired'; id: string; now: number }
  | { type: 'countdown/silence'; id: string; now: number }
  | { type: 'countdown/preset/remove'; id: string }
  | { type: 'countdown/recent/remove'; durationMs: number }
  | { type: 'stopwatch/start'; now: number }
  | { type: 'stopwatch/pause'; now: number }
  | { type: 'stopwatch/lap'; now: number }
  | { type: 'stopwatch/reset' }
  | { type: 'interval/config'; config: IntervalConfig }
  | { type: 'interval/start'; now: number }
  | { type: 'interval/pause'; now: number }
  | { type: 'interval/resume'; now: number }
  | { type: 'interval/reset' }
  | { type: 'metronome/set'; bpm?: number; beatsPerBar?: number; now: number }
  | { type: 'metronome/start'; now: number }
  | { type: 'metronome/stop' }
  | { type: 'world/add'; zoneId: string }
  | { type: 'world/remove'; zoneId: string }
  | { type: 'world/move'; zoneId: string; delta: number }
  | { type: 'meeting/participant/add'; zoneId: string }
  | { type: 'meeting/participant/remove'; id: string }
  | { type: 'meeting/participant/label'; id: string; label: string }
  | { type: 'meeting/participant/zone'; id: string; zoneId: string }
  | { type: 'meeting/participant/hours'; id: string; startMin: number; endMin: number }
  | { type: 'meeting/participant/move'; id: string; delta: number }
  | { type: 'meeting/duration'; durationMin: number }
  | { type: 'meeting/day'; day?: string }
  | {
      type: 'meeting/replace'
      participants: MeetingParticipant[]
      durationMin: number
      day?: string
    }
  // `now`: an occurrence before the alarm was set is not one it missed.
  | { type: 'alarm/add'; time: string; now?: number }
  | { type: 'alarm/remove'; id: string }
  | { type: 'alarm/toggle'; id: string; now?: number }
  | { type: 'alarm/setTime'; id: string; time: string }
  | { type: 'alarm/setDays'; id: string; days: number[]; now?: number }
  | { type: 'alarm/fired'; id: string; at: number }
  | { type: 'alarm/snooze'; id: string; until: number }
  | {
      type: 'settings/set'
      patch: Partial<Pick<SettingsState, 'sound' | 'volume' | 'notifications'>> | { theme: Theme }
    }
  | { type: 'state/replace'; state: AppState }
  | { type: 'state/clear'; localZone: string }
  /** Another tab saved `theirs` over `base`. */
  | { type: 'state/sync'; base: AppState; theirs: AppState }
  /** Undo: puts back the slices as they were. */
  | { type: 'state/restore'; slices: Partial<AppState> }
