# Examples: the addresses of the pages

The addresses do not depend on the operating system, so a site is the same on each computer.

## Name the files of two symbols

<!-- example id="site/urls" runtime="none" -->

Windows and macOS see `Queue` and `queue` as one file. So the second one gets another name.

```ts file=main.ts
import { anchorFor, fileNameFor, moduleFolder, relativeUrl } from '@tsdocurator/site';

const used = new Set<string>();
console.log(fileNameFor('Queue', used), fileNameFor('queue', used), fileNameFor('con', used));
console.log(moduleFolder('@shop/queue/src/[id]/'), anchorFor('#add'));
console.log(relativeUrl('1.0.0/en/index.html', '1.0.0/en/api/queue/Queue.html'));
```

```text output
Queue queue~2 _con
@shop/queue/src/~5bid~5d add
api/queue/Queue.html
```
