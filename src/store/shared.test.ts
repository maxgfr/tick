import { describe, expect, it } from 'vitest'
import { loadState, serialize } from './persist.ts'
import { defaultState } from './reducer.ts'
import { readAncestry, takeIn } from './shared.ts'
import type { AppState } from './types.ts'

const withTimers = (...labels: string[]): AppState => {
  const state = defaultState('UTC')
  const timers = labels.map((label) => ({ id: label, label, totalMs: 60_000 }))
  return { ...state, countdown: { ...state.countdown, timers } }
}
const labels = (state: AppState): string[] => state.countdown.timers.map(({ label }) => label)
const load = (raw: string | null): AppState => loadState(raw, 'UTC')

describe('takeIn', () => {
  const older = serialize(withTimers('Tea'))
  const mine = withTimers('Tea', 'Pasta')
  const ancestry = { raw: serialize(mine), revision: '1', older }
  const stored = (state: AppState, revision = '1') => ({ raw: serialize(state), revision })
  const write = (state: AppState, revision?: string) =>
    takeIn(mine, mine, stored(state, revision), ancestry, load)

  it('takes a write with a new revision for what it is', () => {
    const { state, unstamped } = write(withTimers('Tea'), '2')
    expect(labels(state)).toEqual(['Tea'])
    expect(unstamped).toBe(false)
  })

  it('compares a write without one with what that version started from', () => {
    const { state, unstamped } = write(withTimers('Bread'))
    expect(labels(state).sort()).toEqual(['Bread', 'Pasta'])
    expect(unstamped).toBe(true)
  })

  it('sees through it even when it has not seen the write before', () => {
    // This tab still thinks there is only Tea; Pasta came and was written over.
    const start = withTimers('Tea')
    const { state, unstamped } = takeIn(start, start, stored(start), ancestry, load)
    expect(labels(state)).toEqual(['Tea', 'Pasta'])
    expect(unstamped).toBe(true)
  })

  it('removes nothing when it does not know where that version started', () => {
    const unknown = { ...ancestry, older: null }
    const { state } = takeIn(mine, mine, stored(withTimers('Bread')), unknown, load)
    expect(labels(state).sort()).toEqual(['Bread', 'Pasta', 'Tea'])
  })
})

describe('readAncestry', () => {
  it('reads what was written, and nothing else', () => {
    const ancestry = { raw: '{}', revision: '1', older: null }
    expect(readAncestry(JSON.stringify(ancestry))).toEqual(ancestry)
    for (const text of [null, '', '{', 'null', '{}', '{"raw":1,"revision":"1"}']) {
      expect(readAncestry(text)).toBeNull()
    }
  })
})
