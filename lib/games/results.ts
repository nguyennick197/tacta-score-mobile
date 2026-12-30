export interface Standing<K extends string = string> {
  key: K;
  points: number;
  /** Starts at 1. Equal points share a place, and the next place is skipped. */
  place: number;
}

/** Best score first. */
export function rank<K extends string>(
  entries: readonly { key: K; points: number }[],
  lowestWins = false,
): Standing<K>[] {
  const beats = (a: number, b: number) => (lowestWins ? a < b : a > b);
  return entries
    .map(({ key, points }) => ({
      key,
      points,
      place: 1 + entries.filter((other) => beats(other.points, points)).length,
    }))
    .sort((a, b) => a.place - b.place);
}

const listNames = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Who won, or who is ahead while the game goes on. Tied players share it. */
export function headline(leaders: readonly string[], finished: boolean): string {
  const names = listNames(leaders);
  if (leaders.length === 1) return finished ? `${names} wins!` : `${names} leads`;
  return finished ? `${names} share the victory!` : `${names} are tied`;
}
