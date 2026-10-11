import { siftDown, siftUp } from './internal/index.ts';
import type { Comparator, ICollection } from './types.ts';

/**
 * A binary-heap priority queue. The comparator sets the order.
 *
 * @example
 * Run the jobs with the lowest rank first
 * ```ts
 * const jobs = new PriorityQueue<number>((a, b) => a - b);
 * jobs.enqueue(2);
 * jobs.enqueue(1);
 * jobs.dequeue(); // 1
 * ```
 *
 * @see {@link ICollection}
 * @since 1.0.0
 */
export class PriorityQueue<T> implements ICollection<T> {
  readonly #heap: T[] = [];
  readonly #compare: Comparator<T>;

  /**
   * Makes an empty queue.
   * @param compare - The comparator that sets the order.
   * @param initial - Values to add at the start.
   */
  constructor(compare: Comparator<T>, initial: Iterable<T> = []) {
    this.#compare = compare;
    for (const value of initial) {
      this.enqueue(value);
    }
  }

  /** The number of values in the queue. */
  get size(): number {
    return this.#heap.length;
  }

  /**
   * Adds a value and restores the heap order.
   * @param item - The value to add.
   */
  enqueue(item: T): void {
    this.#heap.push(item);
    siftUp(this.#heap, this.#heap.length - 1, this.#compare);
  }

  /**
   * Removes the first value.
   * @returns The first value, or `undefined` when the queue is empty.
   */
  dequeue(): T | undefined {
    const top = this.#heap[0];
    const last = this.#heap.pop();
    if (this.#heap.length > 0 && last !== undefined) {
      this.#heap[0] = last;
      siftDown(this.#heap, 0, this.#compare);
    }
    return top;
  }

  /**
   * Returns the first value and does not remove it.
   * @deprecated Since 1.2.0. Use {@link PriorityQueue.dequeue} and add the value again.
   */
  peek(): T | undefined {
    return this.#heap[0];
  }

  /** Removes all values. The comparator stays. */
  clear(): void {
    this.#heap.length = 0;
  }

  /** Returns a copy of the heap array. */
  toArray(): T[] {
    return [...this.#heap];
  }
}
