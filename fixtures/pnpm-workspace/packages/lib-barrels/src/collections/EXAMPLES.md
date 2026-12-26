# Examples: collections

## Run the jobs with the lowest rank first

<!-- example id="collections/jobs" runtime="any" -->

A **scheduler** runs the jobs in this order:

1. The rank of the job.
2. The time of the job.

```ts file=main.ts
import { byRank } from './rank.ts';
import { PriorityQueue } from '@fx/lib-barrels/collections';

const jobs = new PriorityQueue<number>(byRank);
jobs.enqueue(2);
jobs.enqueue(1);
console.log(jobs.dequeue());
```

```ts file=rank.ts
export const byRank = (a: number, b: number): number => a - b;
```

```text output
1
```

The second file has the comparator.

## Show the queue in a page

<!-- example id="collections/page" runtime="browser" -->

This example needs the DOM.

```ts file=main.ts
document.title = 'Queue';
```

## An example with no marker

Its id comes from its file and its title.

```ts
console.log('no marker');
```
