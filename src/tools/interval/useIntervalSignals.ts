import { useEffect, useMemo, useRef } from 'react'
import { buildTimeline, phaseAt, totalMs } from '../../engine/intervals.ts'
import { formatHuman } from '../../engine/duration.ts'
import { useNow } from '../../hooks/useNow.tsx'
import { playSignal } from '../../lib/audio.ts'
import { fireNotification } from '../../lib/notify.ts'
import { useStore } from '../../store/context.ts'

const LONG_PHASE_MS = 60_000
const PHASE_NAME: Record<string, string> = { work: 'Work', rest: 'Rest', cooldown: 'Cooldown' }

/**
 * What a running workout has to say: one beep per phase, one notification at
 * the end, and, away from this tab, one for each phase long enough to be spent
 * elsewhere (the work and the breaks of a Pomodoro). A lookup on elapsed time,
 * so each lands once even after a throttled background tab.
 *
 * A phase already under way when this mounts is not news: that is someone
 * changing screens, or opening a workout that ended an hour ago.
 */
export function useIntervalSignals(): void {
  const { interval, settings } = useStore()
  const now = useNow()
  const timeline = useMemo(() => buildTimeline(interval.config), [interval.config])

  const { startedAt } = interval
  let key: string | null = null
  let phaseMs = 0
  if (startedAt !== undefined) {
    const elapsed = now - startedAt
    const phase = phaseAt(timeline, elapsed)
    if (phase !== null) {
      key = `${startedAt}:${phase.kind}:${phase.round}`
      phaseMs = phase.endMs - phase.startMs
    } else if (elapsed >= totalMs(timeline)) key = `${startedAt}:done:0`
  }

  const last = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (key === last.current) return
    const mounted = last.current !== undefined
    last.current = key
    if (key === null || !mounted) return

    const kind = key.split(':')[1]
    if (settings.sound) {
      if (kind === 'done') playSignal('phase-end')
      else if (kind === 'work') playSignal('phase-work')
      else if (kind === 'rest' || kind === 'cooldown') playSignal('phase-rest')
    }
    if (kind === 'done' && settings.notifications) {
      fireNotification('tick · intervals', 'Workout complete — well done.')
    } else if (
      kind !== 'prepare' &&
      phaseMs >= LONG_PHASE_MS &&
      settings.notifications &&
      !document.hasFocus()
    ) {
      fireNotification(
        'tick · intervals',
        `${PHASE_NAME[kind ?? ''] ?? ''}: ${formatHuman(phaseMs)}`,
      )
    }
  }, [key, phaseMs, settings.sound, settings.notifications])
}
