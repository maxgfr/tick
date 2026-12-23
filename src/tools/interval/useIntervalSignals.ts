import { useEffect, useMemo, useRef } from 'react'
import { buildTimeline, phaseAt, totalMs } from '../../engine/intervals.ts'
import { useNow } from '../../hooks/useNow.tsx'
import { playSignal } from '../../lib/audio.ts'
import { fireNotification } from '../../lib/notify.ts'
import { useStore } from '../../store/context.ts'

/**
 * What a running workout has to say: one beep per phase, one notification at
 * the end. A lookup on elapsed time, so each lands once even after a throttled
 * background tab.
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
  if (startedAt !== undefined) {
    const elapsed = now - startedAt
    const phase = phaseAt(timeline, elapsed)
    if (phase !== null) key = `${startedAt}:${phase.kind}:${phase.round}`
    else if (elapsed >= totalMs(timeline)) key = `${startedAt}:done:0`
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
    }
  }, [key, settings.sound, settings.notifications])
}
