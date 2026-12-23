import { expect, it } from 'vitest'
import { mergeStates } from './merge.ts'
import { defaultState } from './reducer.ts'

it('puts the first person of a meeting back in first place', () => {
  const person = (id: string) => ({ id, label: id, zoneId: 'UTC', startMin: 540, endMin: 1020 })
  const meetingOf = (...ids: string[]) => {
    const state = defaultState('UTC')
    return { ...state, meeting: { ...state.meeting, participants: ids.map(person) } }
  }
  // Ana was removed here, Cleo was added in another tab, and then: undo.
  const state = mergeStates(meetingOf('Ben'), meetingOf('Ana', 'Ben'), meetingOf('Ben', 'Cleo'), {
    yields: true,
  })

  expect(state.meeting.participants.map(({ id }) => id)).toEqual(['Ana', 'Ben', 'Cleo'])
})
