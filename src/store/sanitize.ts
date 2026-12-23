/**
 * Entry-level checks for stored or imported state.
 *
 * A slice can have the right shape and still hold one entry that throws at
 * render: a zone the platform does not know, a `null` in a list, a time that
 * is a number. One such entry took the whole app down, on every load. Here the
 * damaged entry is left out and its neighbours are kept.
 */
import { TIME } from '../engine/alarm.ts'
import { clampConfig } from '../engine/intervals.ts'
import { MAX_PARTICIPANTS, isDay, type MeetingParticipant } from '../engine/meeting.ts'
import { isKnownZone } from '../engine/timezones.ts'
import { makeId } from '../lib/id.ts'
import type { AlarmItem, AppState, CountdownItem, Preset, RecentDuration } from './types.ts'

type Loose = Record<string, unknown>

export const isRecord = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isDuration = (value: unknown): value is number => isNumber(value) && value > 0
const text = (value: unknown): string => (typeof value === 'string' ? value : '')

const within = (value: unknown, min: number, max: number, fallback: number): number =>
  isNumber(value) ? Math.min(max, Math.max(min, value)) : fallback

/** The optional timestamps that are really there and really numbers. */
const numbers = <K extends string>(entry: Loose, keys: readonly K[]): Partial<Record<K, number>> =>
  Object.fromEntries(
    keys.filter((key) => isNumber(entry[key])).map((key) => [key, entry[key]]),
  ) as Partial<Record<K, number>>

type Unread = ((what: string) => void) | undefined

/** Keeps what `parse` accepts, gives a repeated id a new one, and reports the rest. */
const list = <T extends { id: string }>(
  value: unknown,
  parse: (entry: Loose) => Omit<T, 'id'> | null,
  what: string,
  unread: Unread,
): T[] => {
  const seen = new Set<string>()
  return (Array.isArray(value) ? value : []).flatMap((entry: unknown): T[] => {
    const parsed = isRecord(entry) ? parse(entry) : null
    if (parsed === null) {
      unread?.(what)
      return []
    }
    const own = text((entry as Loose).id)
    const id = own === '' || seen.has(own) ? makeId() : own
    seen.add(id)
    return [{ id, ...parsed } as T]
  })
}

/** A filter that reports what it leaves out. */
const kept =
  (what: string, accepts: (value: unknown) => boolean, unread: Unread) =>
  (value: unknown): boolean => {
    if (accepts(value)) return true
    unread?.(what)
    return false
  }

/** An earlier version could store a lap below zero, or below the one before it. */
const climbing = (laps: readonly number[]): number[] => {
  let highest = 0
  return laps.map((lap) => {
    highest = Math.max(highest, lap)
    return highest
  })
}

const recents = (value: unknown, unread: Unread): RecentDuration[] =>
  (Array.isArray(value) ? value : []).flatMap((entry: unknown) => {
    // The first shape this shipped in was a bare `number[]`.
    const durationMs = isRecord(entry) ? entry.durationMs : entry
    if (!isDuration(durationMs)) {
      unread?.('recent duration')
      return []
    }
    return [{ label: isRecord(entry) ? text(entry.label) : '', durationMs }]
  })

/**
 * More than a table holds, because two tabs can each have added the last one:
 * the newest must not vanish at the next visit. The meeting itself says that it
 * is one too many. The bound is there for a file someone wrote by hand.
 */
const MOST_PARTICIPANTS = 2 * MAX_PARTICIPANTS

const participants = (value: unknown, unread: Unread): MeetingParticipant[] => {
  const people = list<MeetingParticipant>(
    value,
    ({ label, zoneId, startMin, endMin }) => {
      if (typeof zoneId !== 'string' || !isKnownZone(zoneId)) return null
      if (!isNumber(startMin) || !isNumber(endMin)) return null
      if (startMin < 0 || endMin > 1440 || startMin >= endMin) return null
      return { label: text(label), zoneId, startMin, endMin }
    },
    'person',
    unread,
  )
  for (const _ of people.splice(MOST_PARTICIPANTS)) unread?.('person')
  return people
}

/**
 * `state` has every slice in the right shape; `fallback` is a usable state.
 * `unread` is told of every entry that is left out, by what a person calls it.
 */
export function sanitize(state: AppState, fallback: AppState, unread?: Unread): AppState {
  const { settings, countdown, stopwatch, interval, metronome, world, meeting, alarms } = state
  const people = participants(meeting.participants, unread)
  const { day, ...table } = meeting

  return {
    version: 1,
    settings: {
      theme: ['system', 'light', 'dark'].includes(settings.theme)
        ? settings.theme
        : fallback.settings.theme,
      sound: settings.sound !== false,
      volume: within(settings.volume, 0, 1, fallback.settings.volume),
      notifications: settings.notifications === true,
    },
    countdown: {
      timers: list<CountdownItem>(
        countdown.timers,
        (timer) =>
          isDuration(timer.totalMs)
            ? {
                label: text(timer.label) || 'Timer',
                totalMs: timer.totalMs,
                ...numbers(timer, ['endAt', 'pausedRemainingMs', 'firedAt', 'silencedAt'] as const),
              }
            : null,
        'timer',
        unread,
      ),
      presets: list<Preset>(
        countdown.presets,
        (preset) =>
          isDuration(preset.durationMs)
            ? { label: text(preset.label), durationMs: preset.durationMs }
            : null,
        'preset',
        unread,
      ),
      recents: recents(countdown.recents, unread),
    },
    stopwatch: {
      accumulatedMs: within(stopwatch.accumulatedMs, 0, Number.MAX_SAFE_INTEGER, 0),
      laps: climbing(stopwatch.laps.filter(kept('lap', isNumber, unread))),
      ...numbers(stopwatch as unknown as Loose, ['runningSince'] as const),
    },
    interval: {
      config: clampConfig(interval.config, fallback.interval.config),
      ...numbers(interval as unknown as Loose, ['startedAt', 'pausedElapsedMs'] as const),
    },
    metronome: {
      bpm: within(metronome.bpm, 20, 300, fallback.metronome.bpm),
      beatsPerBar: Math.round(within(metronome.beatsPerBar, 1, 12, fallback.metronome.beatsPerBar)),
      ...numbers(metronome as unknown as Loose, ['runningSince'] as const),
    },
    world: {
      zoneIds: [...new Set(world.zoneIds)].filter(
        kept('city', (zoneId) => typeof zoneId === 'string' && isKnownZone(zoneId), unread),
      ),
    },
    meeting: {
      ...table,
      participants: people.length > 0 ? people : fallback.meeting.participants,
      durationMin: within(meeting.durationMin, 5, 480, fallback.meeting.durationMin),
      ...(typeof day === 'string' && isDay(day) ? { day } : {}),
    },
    alarms: {
      alarms: list<AlarmItem>(
        alarms.alarms,
        (alarm) => {
          const { time, days, enabled } = alarm
          if (typeof time !== 'string' || !TIME.test(time)) return null
          return {
            time,
            days: (Array.isArray(days) ? days : []).filter((day: unknown): day is number =>
              [0, 1, 2, 3, 4, 5, 6].includes(day as number),
            ),
            enabled: enabled !== false,
            ...numbers(alarm, ['lastRangAt', 'snoozedUntil'] as const),
          }
        },
        'alarm',
        unread,
      ),
    },
  }
}
