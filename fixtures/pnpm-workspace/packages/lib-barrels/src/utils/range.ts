/**
 * Makes the numbers from `start` to `end`, without `end`.
 * The wildcard subpath `@fx/lib-barrels/utils/range` exports this file.
 */
export function* range(start: number, end: number, step = 1): Generator<number> {
  for (let value = start; value < end; value += step) {
    yield value;
  }
}

/** Makes the same numbers as {@link range}, as an array, after a delay of zero. */
export async function rangeLater(start: number, end: number): Promise<number[]> {
  await Promise.resolve();
  return [...range(start, end)];
}
