import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDocumentTitle } from './useDocumentTitle.ts'
import { HOME_TITLE, type TitleInput } from './documentTitle.ts'

const Probe = ({ input, now }: { input: TitleInput; now: number }) => {
  useDocumentTitle(input, now)
  return null
}

describe('useDocumentTitle', () => {
  it('writes the priority title', () => {
    render(
      <Probe
        input={{ timers: [{ id: 't1', label: 'Tea', endAt: 1_000 + 60_000, totalMs: 60_000 }] }}
        now={1_000}
      />,
    )
    expect(document.title).toBe('1:00 · tick')
    expect(document.title).not.toBe(HOME_TITLE)
  })

  it('restores the title of the page on unmount', () => {
    // A running countdown used to leave the tab frozen on its last value the
    // moment you navigated to another tool.
    const view = render(
      <Probe
        input={{ timers: [{ id: 't1', label: 'Tea', endAt: 1_000 + 60_000, totalMs: 60_000 }] }}
        now={1_000}
      />,
    )
    expect(document.title).not.toBe(HOME_TITLE)

    view.unmount()
    expect(document.title).toBe(HOME_TITLE)
  })
})
