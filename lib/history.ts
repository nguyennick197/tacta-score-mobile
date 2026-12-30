/** Every state since the start, newest last. Undo just drops the last one. */
export type History<T> = readonly [T, ...T[]];

export const startHistory = <T>(initial: T): History<T> => [initial];

export const latest = <T>(history: History<T>): T => history[history.length - 1];

export const isEdited = (history: History<unknown>): boolean => history.length > 1;

/** Applies a change to the newest state. */
export const push = <T>(history: History<T>, change: (current: T) => T): History<T> => [
  ...history,
  change(latest(history)),
];

export const undo = <T>([first, ...rest]: History<T>): History<T> => [first, ...rest.slice(0, -1)];
