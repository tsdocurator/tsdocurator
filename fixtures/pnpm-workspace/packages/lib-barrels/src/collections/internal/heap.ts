import type { Comparator } from '../types.ts';

/**
 * Moves the value at `index` up until the heap order is correct.
 * @internal
 */
export function siftUp<T>(heap: T[], index: number, compare: Comparator<T>): void {
  let child = index;
  while (child > 0) {
    const parent = (child - 1) >> 1;
    if (compare(heap[child] as T, heap[parent] as T) >= 0) {
      return;
    }
    [heap[child], heap[parent]] = [heap[parent] as T, heap[child] as T];
    child = parent;
  }
}

/**
 * Moves the value at `index` down until the heap order is correct.
 * @internal
 */
export function siftDown<T>(heap: T[], index: number, compare: Comparator<T>): void {
  let parent = index;
  for (;;) {
    const left = parent * 2 + 1;
    const right = left + 1;
    let first = parent;
    if (left < heap.length && compare(heap[left] as T, heap[first] as T) < 0) {
      first = left;
    }
    if (right < heap.length && compare(heap[right] as T, heap[first] as T) < 0) {
      first = right;
    }
    if (first === parent) {
      return;
    }
    [heap[parent], heap[first]] = [heap[first] as T, heap[parent] as T];
    parent = first;
  }
}
