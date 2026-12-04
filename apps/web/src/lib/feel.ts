/** Game-feel timings for interaction (pstack / poteto vocabulary). */

/** Grace window after a control “leaves the ledge”. */
export const COYOTE_MS = 200;

/** Brief freeze that sells a successful hit. */
export const HITSTOP_MS = 70;

/** Single high-contrast confirmation flash. */
export const IMPACT_MS = 90;

export function armCoyote(untilRef: { current: number }, ms = COYOTE_MS): void {
  untilRef.current = performance.now() + ms;
}

export function inCoyote(untilRef: { current: number }): boolean {
  return performance.now() < untilRef.current;
}
