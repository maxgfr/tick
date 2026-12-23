import { useIntervalSignals } from './useIntervalSignals.ts'

/** A workout keeps its beeps on every other screen, like timers and alarms. */
export function IntervalWatcher() {
  useIntervalSignals()
  return null
}
