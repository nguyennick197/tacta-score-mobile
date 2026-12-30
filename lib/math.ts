/** The middle value (the upper one of two), or `fallback` when there are none. */
export function median(values: readonly number[], fallback = NaN): number {
  if (values.length === 0) return fallback;
  return [...values].sort((a, b) => a - b)[values.length >> 1];
}
