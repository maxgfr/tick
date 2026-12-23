import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { decodeMeeting, encodeMeeting } from './engine/meeting.ts'
import { ANCESTRY_KEY, STORAGE_KEY } from './store/persist.ts'
import { defaultState } from './store/reducer.ts'
import type { AppState } from './store/types.ts'

/** What a person does with the whole app, and must not lose doing it. */

// A Wednesday morning.
const NOW = new Date(2026, 4, 6, 9, 0).getTime()

const save = (state: object): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultState('UTC'), ...state }))
}
const stored = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as AppState
const open = (hash = ''): void => {
  window.location.hash = hash
  render(<App />)
}
const go = (hash: string): void => {
  act(() => {
    window.location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}
const pass = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }))
}
const importFile = async (contents: unknown): Promise<void> => {
  const file = new File([JSON.stringify(contents)], 'file.json', { type: 'application/json' })
  vi.useRealTimers()
  fireEvent.change(screen.getByLabelText('Import a backup file', { selector: 'input' }), {
    target: { files: [file] },
  })
  // Once for the file to be read. React renders the outcome when `act` ends, and
  // only then does the delay before saving begin: once more for that.
  await act(() => new Promise((done) => setTimeout(done, 300)))
  await act(() => new Promise((done) => setTimeout(done, 300)))
}

const tea = { id: 't', label: 'Tea', totalMs: 600_000, endAt: NOW + 600_000 }
const withTea = { countdown: { timers: [tea], presets: [], recents: [] } }
const labels = (): string[] => stored().countdown.timers.map((timer) => timer.label)

beforeEach(() => {
  localStorage.clear()
  window.location.hash = ''
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  Object.assign(navigator, { clipboard: { writeText: vi.fn(() => Promise.resolve()) } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.location.hash = ''
})

describe('two tabs', () => {
  it('closes without writing over what the other tab saved', () => {
    open()
    pass(200)
    save(withTea)
    fireEvent(window, new Event('pagehide'))

    expect(labels()).toEqual(['Tea'])
  })

  it('shows what the other tab saved', () => {
    open()
    pass(200)
    save(withTea)
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEY,
          newValue: localStorage.getItem(STORAGE_KEY),
        }),
      )
    })

    expect(screen.getByRole('listitem', { name: 'Timer Tea' })).toBeTruthy()
  })

  it('saves its own change beside the one of the other tab', () => {
    open('#/stopwatch')
    pass(200)
    save(withTea)
    press('Start')
    pass(200)

    expect(labels()).toEqual(['Tea'])
    expect(stored().stopwatch.runningSince).toBe(NOW + 200)
  })
})

describe('two tabs that both changed the timers', () => {
  const bread = { id: 'b', label: 'Bread', totalMs: 600_000, endAt: NOW + 600_000 }
  const list = (...timers: object[]) => ({ countdown: { timers, presets: [], recents: [] } })
  const otherTabSaves = (state: object): void => {
    save(state)
    localStorage.setItem(`${STORAGE_KEY}:revision`, 'other')
  }
  const hearOfIt = (): void => {
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: '{}' }))
    })
  }
  const startOne = (): void => {
    fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '1:30' } })
    press('Start')
  }

  it('keeps the timer of each', () => {
    open()
    pass(200)
    startOne()
    otherTabSaves(withTea)
    pass(200)

    expect(labels()).toHaveLength(2)
    expect(labels()).toContain('Tea')
  })

  it('keeps both when the other tab has an older version, which overwrites', () => {
    open()
    pass(200)
    startOne()
    pass(200)
    // Everything that version knows, over everything, and no new revision.
    save(withTea)
    fireEvent(window, new Event('pagehide'))

    expect(labels()).toHaveLength(2)
    expect(labels()).toContain('Tea')
  })

  describe('one of them older, writing over everything without looking', () => {
    /** Everything that version knows, and no new revision. */
    const olderTabSaves = (...timers: object[]): void => save(list(...timers))
    const close = (): void => {
      fireEvent(window, new Event('pagehide'))
      cleanup()
    }
    const addOne = (): void => {
      open()
      pass(200)
      startOne()
      pass(200)
      close()
    }

    it('does not lose a new timer to it after a reload', () => {
      olderTabSaves(tea)
      addOne()
      open()
      pass(200)
      olderTabSaves(tea)
      hearOfIt()
      pass(200)

      expect(labels().sort()).toEqual(['Tea', 'Timer'])
    })

    it('does not lose one either when nobody was there to see it write', () => {
      olderTabSaves(tea)
      addOne()
      olderTabSaves(tea, bread)
      open()
      expect(screen.getByRole('listitem', { name: 'Timer Timer' })).toBeTruthy()
      pass(200)

      expect(labels().sort()).toEqual(['Bread', 'Tea', 'Timer'])
    })

    it('still lets it remove a timer', () => {
      olderTabSaves(tea, bread)
      addOne()
      olderTabSaves(bread)
      open()
      pass(200)

      expect(labels().sort()).toEqual(['Bread', 'Timer'])
    })

    it('keeps everything when it cannot know where that version started', () => {
      // As the version between the two leaves it: a revision, and nothing else.
      otherTabSaves(list(tea))
      addOne()
      olderTabSaves(bread)
      open()
      pass(200)

      expect(labels().sort()).toEqual(['Bread', 'Tea', 'Timer'])
    })

    it('leaves nothing behind once all data is cleared', () => {
      olderTabSaves({ ...tea, label: 'Dentist' })
      open('#/settings')
      pass(200)
      expect(localStorage.getItem(ANCESTRY_KEY)).toContain('Dentist')
      press('Clear all data')
      press('Yes, clear everything')
      pass(200)

      expect(Object.values({ ...localStorage }).join()).not.toContain('Dentist')
    })
  })

  it('takes back a removal without removing what the other tab added', () => {
    save(withTea)
    open()
    press('Remove')
    pass(200)
    otherTabSaves(list(bread))
    hearOfIt()
    press('Undo')
    pass(200)

    expect(labels().sort()).toEqual(['Bread', 'Tea'])
  })

  it('takes back a removal without ringing again for another timer', () => {
    save(list(tea, { ...bread, endAt: NOW + 1_000 }))
    open()
    fireEvent.click(
      within(screen.getByRole('listitem', { name: 'Timer Tea' })).getByRole('button', {
        name: 'Remove',
      }),
    )
    pass(2_000)
    // It rings when React renders, as `act` ends; the save comes after that.
    pass(200)
    const rang = stored().countdown.timers.find(({ id }) => id === 'b')?.firedAt
    expect(rang).toBeDefined()
    pass(5_000)
    press('Undo')
    pass(200)

    expect(stored().countdown.timers.find(({ id }) => id === 'b')?.firedAt).toBe(rang)
    expect(labels()).toContain('Tea')
  })
})

describe('importing', () => {
  it('refuses a JSON file that is not a backup', async () => {
    save(withTea)
    open('#/settings')
    await importFile({ name: 'x', version: '1.0.0' })

    expect(labels()).toEqual(['Tea'])
    expect(screen.getByText('That file is not a tick backup.')).toBeTruthy()
  })

  it('says what a damaged backup has lost before it replaces anything', async () => {
    const alarms = { alarms: [{ id: 'a', time: '07:00', days: [], enabled: true }] }
    save({ ...withTea, alarms })
    open('#/settings')
    const bread = { ...tea, id: 'b', label: 'Bread' }
    await importFile({ settings: {}, countdown: { timers: [bread, null], presets: [] } })
    expect(labels()).toEqual(['Tea'])
    expect(screen.getByText(/1 timer cannot be read/)).toBeTruthy()

    press('Import the rest')
    await act(() => new Promise((done) => setTimeout(done, 300)))
    expect(labels()).toEqual(['Bread'])
    // The file does not speak of alarms.
    expect(stored().alarms).toEqual(alarms)
  })

  it('can be undone', async () => {
    save(withTea)
    open('#/settings')
    await importFile(defaultState('UTC'))
    expect(labels()).toEqual([])
    press('Undo')
    await act(() => new Promise((done) => setTimeout(done, 300)))

    expect(labels()).toEqual(['Tea'])
  })

  it('gives the paused timer back even after the imported one rang', async () => {
    const { endAt, ...paused } = tea
    save({ countdown: { timers: [{ ...paused, pausedRemainingMs: 5_000 }], presets: [] } })
    open('#/settings')
    // As it was in the file: running, and over by now.
    const ended = { ...tea, endAt: endAt - 3_600_000 }
    await importFile({ settings: {}, countdown: { timers: [ended], presets: [] } })
    expect(stored().countdown.timers[0]?.firedAt).toBeDefined()
    press('Undo')
    await act(() => new Promise((done) => setTimeout(done, 300)))

    expect(stored().countdown.timers[0]?.pausedRemainingMs).toBe(5_000)
  })
})

describe('taking back a removal', () => {
  it('brings a timer back', () => {
    save(withTea)
    open()
    press('Remove')
    expect(screen.queryByRole('listitem', { name: 'Timer Tea' })).toBeNull()
    press('Undo')

    expect(screen.getByRole('listitem', { name: 'Timer Tea' })).toBeTruthy()
  })

  it('brings the laps back after a reset', () => {
    save({ stopwatch: { accumulatedMs: 9_000, laps: [4_000, 9_000] } })
    open('#/stopwatch')
    press('Reset')
    expect(screen.queryByRole('list', { name: 'Laps' })).toBeNull()
    press('Undo')

    expect(
      within(screen.getByRole('list', { name: 'Laps' })).getAllByRole('listitem'),
    ).toHaveLength(2)
  })
})

describe('one damaged entry', () => {
  it.each([
    [
      'a city the browser does not know',
      '#/world',
      { world: { zoneIds: ['Mars/Olympus', 'UTC'] } },
    ],
    ['an empty timer', '#/', { countdown: { timers: [null, tea], presets: [null], recents: [] } }],
    [
      'an alarm without a time',
      '#/',
      { alarms: { alarms: [{ id: 'a', time: 7, enabled: true }] } },
    ],
    [
      'a person in no known place',
      '#/meeting',
      { meeting: { participants: [{}], durationMin: 30 } },
    ],
  ])('does not take the app down: %s', (_, hash, state) => {
    save(state)
    expect(() => open(hash)).not.toThrow()
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('alarms', () => {
  const add = (time: string): void => {
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: time } })
    press('Add alarm')
    pass(300)
  }

  it('does not ring at once, nor count as missed, when set after its time', () => {
    open('#/alarm')
    add('08:55')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    add('07:00')
    expect(screen.queryByText('Missed')).toBeNull()
  })

  it('reads a time typed on a keypad without a colon', () => {
    open('#/alarm')
    add('0730')
    expect(stored().alarms.alarms.map((alarm) => alarm.time)).toEqual(['07:30'])
  })

  it('turns notifications on, not only the permission', async () => {
    vi.spyOn(Notification, 'requestPermission').mockResolvedValue('granted')
    open('#/alarm')
    press('Enable notifications')
    await act(async () => {})
    pass(200)

    expect(stored().settings.notifications).toBe(true)
  })

  it('takes the keyboard while it rings', () => {
    save({ alarms: { alarms: [{ id: 'a', time: '08:59', days: [], enabled: true }] } })
    open()
    const dialog = screen.getByRole('alertdialog')
    expect(dialog.contains(document.activeElement)).toBe(true)

    fireEvent.keyDown(document.activeElement!, { key: '2' })
    expect(window.location.hash).toBe('')
  })
})

describe('intervals', () => {
  it('keeps beeping on another screen', () => {
    const tone = vi.spyOn(AudioContext.prototype, 'createOscillator')
    open('#/interval')
    press('Start')
    fireEvent.pointerDown(window)
    pass(500)
    go('#/stopwatch')
    tone.mockClear()
    pass(10_500)

    expect(tone).toHaveBeenCalled()
  })

  it('lets a number be emptied and typed again', () => {
    open('#/interval')
    const work = screen.getByLabelText<HTMLInputElement>('Work')
    fireEvent.change(work, { target: { value: '' } })
    expect(work.value).toBe('')
    fireEvent.change(work, { target: { value: '45' } })
    fireEvent.blur(work)

    expect(work.value).toBe('45')
  })

  it('does not accept thousands of rounds, which froze every visit', () => {
    open('#/interval')
    fireEvent.change(screen.getByLabelText('Rounds'), { target: { value: '5000' } })
    pass(200)

    expect(stored().interval.config.rounds).toBe(999)
  })
})

describe('meeting', () => {
  const day = '2026-05-06'
  const paris = { id: 'a', label: 'Ana', zoneId: 'Europe/Paris', startMin: 540, endMin: 1020 }

  it('lets the end of the day be typed one digit at a time', () => {
    open('#/meeting')
    const until = screen.getByLabelText<HTMLInputElement>(/^Working until/)
    fireEvent.change(until, { target: { value: '01:00' } })
    expect(until.value).toBe('01:00')
    fireEvent.change(until, { target: { value: '18:00' } })
    fireEvent.blur(until)

    expect(until.value).toBe('18:00')
  })

  it('names the day of the chosen time, whatever day is shown', () => {
    save({ meeting: { participants: [paris], durationMin: 30, day } })
    open('#/meeting')
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Best times' })).getAllByRole('button')[0]!,
    )
    press('Next day')

    expect(screen.getByRole('region', { name: 'Chosen time' }).textContent).toContain(day)
  })

  const table = (...names: string[]) => ({
    meeting: {
      participants: names.map((name) => ({ ...paris, id: name, label: name })),
      durationMin: 30,
      day,
    },
  })
  const seated = (): string[] => stored().meeting.participants.map(({ label }) => label)
  const full = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

  it('says that there is no room to undo a removal, and does it once there is', () => {
    save(table(...full))
    open('#/meeting')
    press('Remove B')
    fireEvent.change(screen.getByLabelText('Add a participant'), {
      target: { value: 'Asia/Tokyo' },
    })
    press('Undo')
    pass(200)
    expect(seated()).toEqual(['A', 'C', 'D', 'E', 'F', 'G', 'H', ''])
    expect(screen.getByText(/room for 8 people/)).toBeTruthy()

    press('Remove Tokyo')
    press('Undo')
    pass(200)
    expect(seated()).toEqual(full)
  })

  it('keeps a ninth person two tabs came to, and makes no link nobody can open', () => {
    save(table(...full, 'I'))
    open('#/meeting')
    pass(200)
    expect(seated()).toEqual([...full, 'I'])
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Best times' })).getAllByRole('button')[0]!,
    )
    press('Copy link')

    expect(navigator.clipboard.writeText).not.toHaveBeenCalled()
    expect(screen.getByText(/A link holds 8 people at most/)).toBeTruthy()
  })

  it('opens a shared time on its own day', () => {
    const atMs = Date.UTC(2026, 5, 10, 8, 0)
    open(`#/meeting/${encodeMeeting({ v: 1, participants: [paris], durationMin: 30, atMs })}`)
    press('Load it')

    expect(screen.getByText('Wednesday 2026-06-10', { selector: 'p.tnum' })).toBeTruthy()
  })

  it('refuses a shared time after which there are no dates', () => {
    const payload = encodeMeeting({ v: 1, participants: [paris], durationMin: 30, atMs: 8.64e15 })
    expect(decodeMeeting(payload)).toBeNull()
  })

  it('starts from today, not from a day picked in an earlier visit', () => {
    save({ meeting: { participants: [paris], durationMin: 30, day: '2026-05-01' } })
    open('#/meeting')

    expect(screen.queryByText(/2026-05-01/)).toBeNull()
  })

  it('does not say copied when the browser refused', async () => {
    Object.assign(navigator, { clipboard: { writeText: () => Promise.reject(new Error('no')) } })
    save({ meeting: { participants: [paris], durationMin: 30, day } })
    open('#/meeting')
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Best times' })).getAllByRole('button')[0]!,
    )
    press('Copy summary')
    await act(async () => {})

    expect(screen.queryByText('Summary copied.')).toBeNull()
  })
})

describe('what the figures say', () => {
  it('starts a 1:30 timer at 1:30', () => {
    open()
    vi.setSystemTime(NOW + 200)
    fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '1:30' } })
    press('Start')

    const card = within(screen.getByRole('list', { name: 'Running timers' }))
    expect(card.getByText('1:30')).toBeTruthy()
  })

  it('starts the stopwatch at zero, not below', () => {
    open('#/stopwatch')
    vi.setSystemTime(NOW + 5_000)
    press('Start')

    expect(screen.getByLabelText('Stopwatch').textContent).not.toContain('-')
  })

  it('gives the exact distance to a city on a quarter hour', () => {
    save({ world: { zoneIds: ['Asia/Kathmandu'] } })
    open('#/world')
    expect(screen.getByText(/\.(25|75)h/)).toBeTruthy()
  })

  it('says when the sound is off, and turns it on', () => {
    open()
    fireEvent.keyDown(window, { key: 'm' })
    press('Turn sound on')
    pass(200)

    expect(stored().settings.sound).toBe(true)
  })
})
