import { describe, expect, it } from 'vitest'
import { mergeStates } from './merge.ts'
import { defaultState } from './reducer.ts'
import type { AppState } from './types.ts'

const person = (id: string, label = id) => ({
  id,
  label,
  zoneId: 'UTC',
  startMin: 540,
  endMin: 1020,
})
const meetingOf = (...people: (string | ReturnType<typeof person>)[]): AppState => {
  const state = defaultState('UTC')
  const participants = people.map((one) => (typeof one === 'string' ? person(one) : one))
  return { ...state, meeting: { ...state.meeting, participants } }
}
const labels = (state: AppState): string[] => state.meeting.participants.map(({ label }) => label)

it('puts the first person of a meeting back in first place', () => {
  // Ana was removed here, Cleo was added in another tab, and then: undo.
  const state = mergeStates(meetingOf('Ben'), meetingOf('Ana', 'Ben'), meetingOf('Ben', 'Cleo'), {
    yields: true,
  })

  expect(state.meeting.participants.map(({ id }) => id)).toEqual(['Ana', 'Ben', 'Cleo'])
})

describe('the order of a list changed on one side', () => {
  const before = meetingOf('a', 'b', 'c')

  it('is kept when the other side renamed someone', () => {
    const moved = meetingOf('b', 'a', 'c')
    const renamed = meetingOf('a', person('b', 'Ben'), 'c')

    expect(labels(mergeStates(before, moved, renamed))).toEqual(['Ben', 'a', 'c'])
    expect(labels(mergeStates(before, renamed, moved))).toEqual(['Ben', 'a', 'c'])
  })

  it('is kept when the other side added and removed people', () => {
    const moved = meetingOf('c', 'b', 'a')
    const others = meetingOf('a', 'b', 'd')

    expect(labels(mergeStates(before, moved, others))).toEqual(['b', 'd', 'a'])
    expect(labels(mergeStates(before, others, moved))).toEqual(['b', 'd', 'a'])
  })

  it('is the one of the last change when both moved someone, and not that of an undo', () => {
    const mine = meetingOf('b', 'a', 'c')
    const theirs = meetingOf('a', 'c', 'b')

    expect(labels(mergeStates(before, mine, theirs))).toEqual(['b', 'a', 'c'])
    expect(labels(mergeStates(before, mine, theirs, { yields: true }))).toEqual(['a', 'c', 'b'])
  })
})
