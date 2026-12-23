/**
 * What is in storage, and what it grew from.
 *
 * Every write of this version comes with a new revision, and starts from the
 * state its tab last saw. The first versions of tick do neither: a tab that
 * still runs one writes everything it knows over everything there is. Its write
 * can be told by the revision, which it leaves as it was, but to tell what it
 * removed from what it never knew takes the state *it* started from.
 *
 * So that state is kept in storage, beside a copy of the last write that had a
 * revision. In memory both were gone after a reload, and the next old tab to
 * close took away what had been added since.
 */
import { mergeStates } from './merge.ts'
import type { AppState } from './types.ts'

export interface Stored {
  raw: string | null
  revision: string | null
}

/** The last write that had a revision, and the last one known to have had none. */
export interface Ancestry extends Stored {
  older: string | null
}

export const readAncestry = (text: string | null): Ancestry | null => {
  try {
    const { raw, revision, older } = JSON.parse(text ?? 'null') as Ancestry
    return typeof raw === 'string' && typeof revision === 'string'
      ? { raw, revision, older: typeof older === 'string' ? older : null }
      : null
  } catch {
    return null
  }
}

/** Without a common state nothing can be called removed: every entry stays. */
const unknownBase = (theirs: AppState): AppState => ({
  ...theirs,
  countdown: { timers: [], presets: [], recents: [] },
  world: { zoneIds: [] },
  meeting: { ...theirs.meeting, participants: [] },
  alarms: { alarms: [] },
})

/**
 * `mine`, which grew from `known`, with what is in storage now.
 *
 * `unstamped` says that a version without revisions wrote last. Its write has to
 * be answered with one that has a revision, or the next tab to look could not
 * tell that it has been dealt with.
 */
export function takeIn(
  known: AppState,
  mine: AppState,
  stored: Stored,
  ancestry: Ancestry,
  load: (raw: string | null) => AppState,
): { state: AppState; unstamped: boolean } {
  const theirs = load(stored.raw)
  if (ancestry.revision !== stored.revision || ancestry.raw === stored.raw) {
    return { state: mergeStates(known, mine, theirs), unstamped: false }
  }
  const before = mergeStates(known, mine, load(ancestry.raw))
  const base = ancestry.older === null ? unknownBase(theirs) : load(ancestry.older)
  return { state: mergeStates(base, before, theirs), unstamped: true }
}
