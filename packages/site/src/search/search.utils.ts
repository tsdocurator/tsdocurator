/**
 * @fileoverview
 * @summary The helpers of the search index.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Makes a table that gives each new value the next position.
 * @returns {{ list: string[], at: (value: string) => number }} The values in order, and a function that returns the position of a value, adding it when it is new.
 */
export function table(): {
  /** The values, in order. */
  readonly list: string[];
  /** Returns the position of a value, and adds the value when it is new. */
  readonly at: (value: string) => number;
} {
  const list: string[] = [];
  const positions = new Map<string, number>();
  return {
    list,
    at: (value) => {
      let position = positions.get(value);
      if (position === undefined) {
        position = list.length;
        list.push(value);
        positions.set(value, position);
      }
      return position;
    },
  };
}
