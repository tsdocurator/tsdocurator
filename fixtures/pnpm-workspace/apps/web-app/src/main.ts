import { PriorityQueue } from '@fx/lib-barrels';

import { routes } from './routes/index.ts';
import { Greeter } from './services/greeter.ts';

const queue = new PriorityQueue<string>((a, b) => a.localeCompare(b));
for (const route of routes) {
  queue.enqueue(route.path);
}

console.log(new Greeter('docs').greet(), queue.size);
