import { useEffect, useMemo } from 'react'
import { Button } from '../../components/Button.tsx'
import { buildTimeline, phaseAt, PRESETS, totalMs } from '../../engine/intervals.ts'
import type { IntervalConfig, Phase } from '../../engine/intervals.ts'
import { formatClock } from '../../engine/duration.ts'
import { useNow } from '../../hooks/useNow.tsx'
import { useWakeLock } from '../../hooks/useWakeLock.ts'
import { unlockAudio } from '../../lib/audio.ts'
import { useDispatch, useStore } from '../../store/context.ts'
import { IntervalConfigForm } from './IntervalConfigForm.tsx'
import { PhaseBanner } from './PhaseBanner.tsx'
import { useIntervalSignals } from './useIntervalSignals.ts'

const PHASE_LABEL: Record<Phase['kind'], string> = {
  prepare: 'READY',
  work: 'WORK',
  rest: 'REST',
  cooldown: 'COOL',
}

/**
 * HIIT/Tabata/EMOM. The timeline is built once from the config; where you
 * are in the workout is always a lookup on elapsed time.
 */
export function IntervalView() {
  const { interval } = useStore()
  const dispatch = useDispatch()
  const now = useNow()

  const timeline = useMemo(() => buildTimeline(interval.config), [interval.config])
  const total = totalMs(timeline)

  const running = interval.startedAt !== undefined
  const active = running || interval.pausedElapsedMs !== undefined
  const elapsed =
    interval.pausedElapsedMs ??
    (interval.startedAt !== undefined ? Math.max(0, now - interval.startedAt) : 0)
  const phase = active && elapsed < total ? phaseAt(timeline, elapsed) : null
  const done = active && elapsed >= total
  const phaseRemaining = phase !== null ? phase.endMs - elapsed : 0

  useEffect(() => {
    const unlock = (): void => unlockAudio()
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  useWakeLock(running)

  useIntervalSignals()

  const banner = done ? 'DONE' : phase ? PHASE_LABEL[phase.kind] : null

  return (
    <div className="flex flex-col gap-6">
      {banner !== null && (
        <PhaseBanner
          banner={banner}
          remainingMs={done ? 0 : phaseRemaining}
          round={
            phase && phase.round > 0
              ? `Round ${phase.round} of ${interval.config.rounds}`
              : undefined
          }
          elapsedMs={Math.min(elapsed, total)}
          totalMs={total}
        />
      )}

      <div className="flex flex-wrap gap-2">
        {!active && (
          <Button
            variant="primary"
            // Every phase set to zero builds an empty timeline: starting it
            // would finish instantly and play the end signal on the spot.
            disabled={total <= 0}
            onClick={() => dispatch({ type: 'interval/start', now: Date.now() })}
          >
            Start
          </Button>
        )}
        {running && !done && (
          <Button onClick={() => dispatch({ type: 'interval/pause', now: Date.now() })}>
            Pause
          </Button>
        )}
        {!running && active && !done && (
          <Button
            variant="primary"
            onClick={() => dispatch({ type: 'interval/resume', now: Date.now() })}
          >
            Resume
          </Button>
        )}
        {active && <Button onClick={() => dispatch({ type: 'interval/reset' })}>Reset</Button>}
      </div>

      {!active && (
        <>
          <div className="flex flex-wrap gap-2" aria-label="Workout presets">
            {PRESETS.map((preset) => (
              <Button
                key={preset.id}
                onClick={() => dispatch({ type: 'interval/config', config: preset.config })}
              >
                {preset.name}
              </Button>
            ))}
          </div>

          <IntervalConfigForm
            config={interval.config}
            onChange={(config: IntervalConfig) => dispatch({ type: 'interval/config', config })}
          />
        </>
      )}

      <p className="text-sm" style={{ color: 'var(--ink-3)' }}>
        {interval.config.rounds} rounds · {formatClock(total)} total
        {total <= 0 && ' — give at least one phase a duration'}
      </p>
    </div>
  )
}
