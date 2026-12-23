import { describe, expect, it } from 'vitest'
import { defaultState } from './reducer.ts'
import { loadState, readBackup, STORAGE_KEY, serialize } from './persist.ts'
import type { AppState } from './types.ts'

describe('serialize / loadState round-trip', () => {
  it('round-trips a full state', () => {
    const state = defaultState('UTC')
    expect(loadState(serialize(state), 'UTC')).toEqual(state)
  })

  it('round-trips a state mid-run — a countdown survives the reload', () => {
    const state = {
      ...defaultState('UTC'),
      countdown: {
        timers: [{ id: 't1', label: 'Tea', totalMs: 300_000, endAt: 123_456_789 }],
        presets: [],
        recents: [],
      },
    }
    const loaded = loadState(serialize(state), 'UTC')
    expect(loaded.countdown.timers[0]).toMatchObject({ endAt: 123_456_789, label: 'Tea' })
  })

  it('round-trips a metronome run — the pulse survives the reload', () => {
    const state = {
      ...defaultState('UTC'),
      metronome: { bpm: 120, beatsPerBar: 4, runningSince: 123_456_789 },
    }
    const loaded = loadState(serialize(state), 'UTC')
    expect(loaded.metronome).toEqual({ bpm: 120, beatsPerBar: 4, runningSince: 123_456_789 })
  })
})

describe('loadState resilience', () => {
  it('returns the default state for missing storage', () => {
    expect(loadState(null, 'UTC')).toEqual(defaultState('UTC'))
    expect(loadState('', 'UTC')).toEqual(defaultState('UTC'))
  })

  it('returns the default state for corrupted storage', () => {
    expect(loadState('{not json', 'UTC')).toEqual(defaultState('UTC'))
    expect(loadState('"just a string"', 'UTC')).toEqual(defaultState('UTC'))
  })

  it('fills in slices an older version did not have', () => {
    const older = serialize(defaultState('UTC'))
    const olderJson = JSON.parse(older) as Record<string, unknown>
    delete olderJson.metronome
    delete olderJson.alarms

    const loaded = loadState(JSON.stringify(olderJson), 'UTC')
    expect(loaded.metronome).toEqual(defaultState('UTC').metronome)
    expect(loaded.alarms).toEqual(defaultState('UTC').alarms)
  })

  it('drops unknown fields rather than crashing', () => {
    const noisy = { ...JSON.parse(serialize(defaultState('UTC'))), fromTheFuture: true }
    const loaded = loadState(JSON.stringify(noisy), 'UTC')
    expect(loaded.version).toBe(1)
    expect(loaded).not.toHaveProperty('fromTheFuture')
  })
})

describe('STORAGE_KEY', () => {
  it('is namespaced to the app', () => {
    expect(STORAGE_KEY).toMatch(/^tick:/)
  })
})

describe('loadState, against a malformed backup', () => {
  it('rejects a slice that lost its shape instead of adopting it', () => {
    // The import dialog hands any JSON file to this function. `{}` used to
    // pass the `typeof === 'object'` check, and `timers.some(...)` then threw
    // on every render — with the bad state already persisted.
    const loaded = loadState(JSON.stringify({ countdown: {} }), 'UTC')
    expect(Array.isArray(loaded.countdown.timers)).toBe(true)
    expect(Array.isArray(loaded.countdown.presets)).toBe(true)
  })

  it('rejects an array where an object belongs', () => {
    const loaded = loadState(JSON.stringify({ world: [], alarms: [] }), 'UTC')
    expect(Array.isArray(loaded.world.zoneIds)).toBe(true)
    expect(Array.isArray(loaded.alarms.alarms)).toBe(true)
  })

  it('rejects each malformed slice on its own, keeping the good ones', () => {
    const loaded = loadState(
      JSON.stringify({
        stopwatch: {},
        metronome: { bpm: 144, beatsPerBar: 3 },
        world: { zoneIds: ['Europe/Paris'] },
      }),
      'UTC',
    )
    expect(loaded.stopwatch.accumulatedMs).toBe(0)
    expect(loaded.stopwatch.laps).toEqual([])
    // The well-formed neighbours are untouched.
    expect(loaded.metronome.bpm).toBe(144)
    expect(loaded.world.zoneIds).toEqual(['Europe/Paris'])
  })

  it('fills settings keys an older build never wrote', () => {
    const loaded = loadState(JSON.stringify({ settings: { theme: 'dark' } }), 'UTC')
    expect(loaded.settings.theme).toBe('dark')
    expect(loaded.settings.volume).toBe(0.7)
    expect(loaded.settings.sound).toBe(true)
  })

  it('still never throws, whatever it is handed', () => {
    for (const raw of ['null', '[]', '"a string"', '42', '{"interval":{"config":null}}']) {
      expect(() => loadState(raw, 'UTC')).not.toThrow()
    }
  })
})

describe('recent durations, from an older build', () => {
  it('carries plain numbers over instead of forgetting them', () => {
    // The first shape `recents` shipped in was a bare number array.
    const loaded = loadState(
      JSON.stringify({
        countdown: { timers: [], presets: [], recents: [60_000, 180_000] },
      }),
      'UTC',
    )
    expect(loaded.countdown.recents).toEqual([
      { label: '', durationMs: 60_000 },
      { label: '', durationMs: 180_000 },
    ])
  })

  it('keeps well-formed entries and drops nonsense, without throwing', () => {
    const loaded = loadState(
      JSON.stringify({
        countdown: {
          timers: [],
          presets: [],
          recents: [{ label: 'Pasta', durationMs: 660_000 }, null, 'nope', { label: 'x' }],
        },
      }),
      'UTC',
    )
    expect(loaded.countdown.recents).toEqual([{ label: 'Pasta', durationMs: 660_000 }])
  })

  it('tolerates the key being absent or the wrong type', () => {
    for (const recents of [undefined, 'nope', 42]) {
      const loaded = loadState(
        JSON.stringify({ countdown: { timers: [], presets: [], recents } }),
        'UTC',
      )
      expect(loaded.countdown.recents).toEqual([])
    }
  })
})

it('repairs laps an earlier version stored below zero', () => {
  const stopwatch = { accumulatedMs: 9_000, laps: [-60_000, 4_000, 1_000, 9_000] }
  const loaded = loadState(JSON.stringify({ stopwatch }), 'UTC')
  expect(loaded.stopwatch.laps).toEqual([0, 4_000, 4_000, 9_000])
})

describe('readBackup', () => {
  const current: AppState = {
    ...defaultState('UTC'),
    stopwatch: { accumulatedMs: 5_000, runningSince: 1_000, laps: [] },
    alarms: { alarms: [{ id: 'a', time: '07:00', days: [], enabled: true }] },
  }
  const countdown = { timers: [], presets: [] }

  it('takes a whole backup over as it is', () => {
    const file = defaultState('Asia/Tokyo')
    const read = readBackup(JSON.parse(serialize(file)), current, 'UTC')
    expect(read).toEqual({ state: file, unread: [] })
  })

  it('leaves alone what an older version could not write', () => {
    const read = readBackup({ settings: {}, countdown }, current, 'UTC')
    expect(read?.unread).toEqual([])
    expect(read?.state.alarms).toEqual(current.alarms)
    expect(read?.state.stopwatch).toEqual(current.stopwatch)
  })

  it('does not start a stopwatch that was saved paused', () => {
    const stopwatch = { accumulatedMs: 9_000, laps: [] }
    const read = readBackup({ settings: {}, countdown, stopwatch }, current, 'UTC')
    expect(read?.state.stopwatch).toEqual(stopwatch)
  })

  it('counts what it cannot read', () => {
    const file = {
      settings: {},
      countdown: { timers: [null, {}], presets: [{ durationMs: 'long' }], recents: [60_000, null] },
      world: { zoneIds: ['UTC', 'Mars/Olympus'] },
      meeting: { participants: [{}, {}], durationMin: 30 },
      alarms: { alarms: 'none' },
    }
    const read = readBackup(file, current, 'UTC')
    expect(read?.unread.toSorted()).toEqual([
      '1 city',
      '1 preset',
      '1 recent duration',
      '2 people',
      '2 timers',
      'the alarms part',
    ])
    expect(read?.state.alarms).toEqual(current.alarms)
  })

  it('is null for a file that is no backup', () => {
    for (const file of [null, [], 'x', { name: 'x' }, { settings: {}, countdown: {} }]) {
      expect(readBackup(file, current, 'UTC')).toBeNull()
    }
  })
})
