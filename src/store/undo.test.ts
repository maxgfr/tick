import { describe, expect, it } from 'vitest'
import { defaultState, reducer } from './reducer.ts'
import type { AlarmItem, AppState, CountdownItem } from './types.ts'
import { undone } from './undo.ts'

const withTimers = (...timers: CountdownItem[]): AppState => {
  const state = defaultState('UTC')
  return { ...state, countdown: { ...state.countdown, timers } }
}
const withAlarm = (alarm: Partial<AlarmItem>): AppState => ({
  ...defaultState('UTC'),
  alarms: { alarms: [{ id: 'a', time: '07:00', days: [], enabled: true, ...alarm }] },
})

describe('undoing an import', () => {
  const paused = { id: 't', label: 'Tea', totalMs: 600_000, pausedRemainingMs: 300_000 }
  const running = { id: 't', label: 'Tea', totalMs: 600_000, endAt: 1_000 }
  const undo = { label: '', before: withTimers(paused), after: withTimers(running) }

  it('brings a paused timer back after the imported one rang and was stopped', () => {
    const rang = reducer(undo.after, { type: 'countdown/fired', id: 't', now: 2_000 })
    expect(undone(undo, rang).countdown.timers).toEqual([paused])

    const stopped = reducer(rang, { type: 'countdown/silence', id: 't', now: 3_000 })
    expect(undone(undo, stopped).countdown.timers).toEqual([paused])
  })

  it('leaves a timer alone that was started again since', () => {
    const again = reducer(undo.after, { type: 'countdown/restart', id: 't', now: 5_000 })
    expect(undone(undo, again)).toEqual(again)
  })

  it('brings an alarm back after the imported one was dismissed', () => {
    const before = withAlarm({ time: '06:30' })
    const after = withAlarm({})
    const dismissed = reducer(after, { type: 'alarm/fired', id: 'a', at: 9_000 })

    expect(undone({ label: '', before, after }, dismissed)).toEqual(before)
  })

  it('does not ring again for a timer that both had', () => {
    const before = withTimers(paused, { ...running, id: 'b' })
    const after = withTimers(running, { ...running, id: 'b' })
    const rang = reducer(after, { type: 'countdown/fired', id: 'b', now: 2_000 })

    expect(undone({ label: '', before, after }, rang).countdown.timers).toEqual([
      paused,
      { ...running, id: 'b', firedAt: 2_000 },
    ])
  })
})
