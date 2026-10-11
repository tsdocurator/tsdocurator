/**
 * Compares two values.
 * @returns A negative number when `a` comes first, zero when they are equal, else a positive number.
 */
export type Comparator<T> = (a: T, b: T) => number;

/**
 * A group of values with a size.
 * @typeParam T - The type of the values.
 */
export interface ICollection<T> {
  /** The number of values. */
  readonly size: number;
  /** Removes all values. */
  clear(): void;
  /** Returns the values in order. */
  toArray(): T[];
}
