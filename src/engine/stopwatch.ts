/**
 * How long a stopwatch has run.
 *
 * The system clock can be set back while it runs: by hand, or by the network.
 * It then stands still until the clock has caught up. It never shows less than
 * a lap already taken, and never less than nothing. The time shown on the tap
 * that starts it is a frame older than the start, which is the same case.
 */
export interface Stopwatch {
  accumulatedMs: number
  /** Absent while paused. */
  runningSince?: number
  /** Elapsed-at-lap snapshots, oldest first. */
  laps: readonly number[]
}

export function elapsedMs({ accumulatedMs, runningSince, laps }: Stopwatch, now: number): number {
  const run = runningSince === undefined ? 0 : Math.max(0, now - runningSince)
  return Math.max(accumulatedMs + run, laps.at(-1) ?? 0)
}
