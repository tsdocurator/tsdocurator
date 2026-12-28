# Examples: the search index

The index is in one script for each language, so the search works with no server.

## Make an index smaller

<!-- example id="site/search" runtime="none" -->

The packed form writes each folder and each owner one time.

```ts file=main.ts
import { packSearchIndex, type ISearchIndex } from '@tsdocurator/site';

const index: ISearchIndex = {
  prefix: '1.0.0/en',
  kinds: ['class', 'method'],
  pages: ['api/queue/Queue.html'],
  places: ['@shop/queue'],
  entries: [
    ['Queue', '', 0, 0, '', 0],
    ['add', 'Queue', 1, 0, 'add', 0],
  ],
};
const packed = packSearchIndex(index);
console.log(packed.folders, packed.pages, packed.owners);
console.log(JSON.stringify(packed.entries));
```

```text output
[ 'api/queue/' ] [ 0 ] [ '', 'Queue' ]
[["Queue",0,0,0,0],["add",1,1,0,0]]
```
