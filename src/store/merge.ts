import type { AppState } from './types.ts'

/**
 * Another tab saved since this one last looked. Its slices are taken, except
 * those this tab changed itself: the reducer keeps the object of a slice it
 * does not touch, so "same object as before" means "not mine".
 */
export const mergeSlices = (base: AppState, mine: AppState, theirs: AppState): AppState =>
  Object.fromEntries(
    Object.keys(theirs).map((key) => {
      const slice = key as keyof AppState
      return [slice, mine[slice] === base[slice] ? theirs[slice] : mine[slice]]
    }),
  ) as unknown as AppState
