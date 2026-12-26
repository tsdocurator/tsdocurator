# Take the largest value

The comparator sets the order, so `b - a` gives the largest value first.

```ts
import { PriorityQueue } from '@fx/lib-barrels';

const queue = new PriorityQueue<number>((a, b) => b - a, [1, 3, 2]);
console.log(queue.dequeue());
```

```text output
3
```
