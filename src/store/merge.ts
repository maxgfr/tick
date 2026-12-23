import type { AppState } from './types.ts'

/**
 * One state, changed from several sides.
 *
 * Every change is a pair: the state it started from (`base`) and the state it
 * led to (`mine`). Applying only what differs between the two to the state as
 * it is now (`theirs`) is what lets a tab save without erasing another tab's
 * work, and what lets undo take back one action without touching anything since.
 *
 * Lists are compared entry by entry, and their order is one more thing that a
 * side changed or did not. An entry is taken whole, and so is a clock that runs:
 * half of one side's timing and half of the other's is no timing.
 */
type Entries = Record<string, unknown>
type Merge = (from: unknown, to: unknown, now: unknown) => unknown

/** By value: what comes back from storage is never the same object. */
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && same((a as Entries)[key], (b as Entries)[key]))
  )
}

/** Whether what is in both lists is not in the same order. */
const moved = (a: readonly unknown[], b: readonly unknown[]): boolean =>
  !same(
    a.filter((key) => b.includes(key)),
    b.filter((key) => a.includes(key)),
  )

/** `lead`, with what only `other` has put behind the neighbour it has there. */
const weave = (lead: readonly unknown[], other: readonly unknown[]): unknown[] => {
  const order = [...lead]
  for (const [index, key] of other.entries()) {
    if (order.includes(key)) continue
    order.splice(index === 0 ? 0 : order.indexOf(other[index - 1]) + 1, 0, key)
  }
  return order
}

/**
 * `yields` decides who wins where both sides changed the same thing. A save
 * does not yield, because what was just done must not be lost. Undo does:
 * whatever became of it later stays.
 */
export function mergeStates(
  base: AppState,
  mine: AppState,
  theirs: AppState,
  { yields = false } = {},
): AppState {
  /** Settles what only one side changed, and asks `both` about the rest. */
  const either =
    (both: Merge): Merge =>
    (from, to, now) =>
      same(from, to) ? now : same(from, now) ? to : both(from, to, now)

  const whole = either((_, to, now) => (yields ? now : to))

  const fields = (parts: Record<string, Merge> = {}): Merge =>
    either((from, to, now) => {
      const merged = { ...(now as Entries) }
      for (const key of new Set([...Object.keys(from as Entries), ...Object.keys(to as Entries)])) {
        const [before, here, there] = [from, to, now].map((side) => (side as Entries)[key])
        merged[key] = (parts[key] ?? whole)(before, here, there)
        // An optional field that is not there, and not one that is undefined.
        if (merged[key] === undefined) delete merged[key]
      }
      return merged
    })

  const list = (keyOf: (entry: never) => unknown): Merge =>
    either((from, to, now) => {
      const [before, here, merged] = [from, to, now].map(
        (side) => new Map((side as unknown[]).map((entry) => [keyOf(entry as never), entry])),
      ) as [Map<unknown, unknown>, Map<unknown, unknown>, Map<unknown, unknown>]

      const [was, mine, theirs] = [before, here, merged].map((side) => [...side.keys()]) as [
        unknown[],
        unknown[],
        unknown[],
      ]

      for (const key of new Set([...was, ...mine])) {
        const entry = here.get(key)
        if (same(before.get(key), entry)) continue
        if (yields && !same(before.get(key), merged.get(key))) continue
        if (entry === undefined) merged.delete(key)
        else merged.set(key, entry)
      }

      const leads = moved(was, mine) && !(yields && moved(was, theirs))
      const order = leads ? weave(mine, theirs) : weave(theirs, mine)
      return order.filter((key) => merged.has(key)).map((key) => merged.get(key))
    })

  const byId = list(({ id }: { id: string }) => id)

  return fields({
    settings: fields(),
    countdown: fields({
      timers: byId,
      presets: byId,
      recents: list(({ durationMs }: { durationMs: number }) => durationMs),
    }),
    world: fields({ zoneIds: list((zoneId: string) => zoneId) }),
    meeting: fields({ participants: byId }),
    alarms: fields({ alarms: byId }),
  })(base, mine, theirs) as AppState
}
