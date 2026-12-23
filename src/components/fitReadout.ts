/**
 * A font size at which a readout fits the width it has.
 *
 * Cells are as wide as they are, so ten hours on the stopwatch pushed a phone's
 * page sideways. `taken` is the width already spent beside the readout.
 */
export function fitReadout(text: string, max: string, taken = '4rem'): string {
  const ems = [...text].reduce((sum, char) => sum + (/[:. ]/.test(char) ? 0.45 : 0.92), 0)
  return `min(${max}, calc((100vw - ${taken}) / ${ems.toFixed(2)}))`
}
