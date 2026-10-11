import type { ICollection } from './types.ts';

/**
 * A buffer with a fixed capacity. When it is full, a new value replaces the oldest value.
 * @since 1.2.0
 */
export class RingBuffer<T> implements ICollection<T> {
  readonly #items: T[] = [];

  /**
   * Makes an empty buffer.
   * @param capacity - The largest number of values.
   */
  constructor(readonly capacity: number) {}

  get size(): number {
    return this.#items.length;
  }

  /**
   * Adds a value.
   * @param item - The value to add.
   * @returns The value that the buffer removed, or `undefined`.
   */
  push(item: T): T | undefined {
    this.#items.push(item);
    return this.#items.length > this.capacity ? this.#items.shift() : undefined;
  }

  clear(): void {
    this.#items.length = 0;
  }

  toArray(): T[] {
    return [...this.#items];
  }
}
