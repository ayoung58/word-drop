// "Today" for the Daily mode is the player's own calendar date. The scene reads the clock and passes the Date in,
// so nothing here reads a clock itself (see the architecture tests) and tests can use any date they like.

const two = (n: number): string => String(n).padStart(2, '0');

/** The ISO date ('2026-11-28') on the clock of the device the Date was made on. Local getters on purpose, not toISOString (that is UTC). */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
