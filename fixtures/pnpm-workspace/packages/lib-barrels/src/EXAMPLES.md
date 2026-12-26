# Examples: `@fx/lib-barrels`

Real uses of the package. The [guide](../../../docs/GUIDE.md#install) installs it, and the [collections](collections/EXAMPLES.md) have their own examples.

## Keep a number in its limits

<!-- example id="lib-barrels/limit" runtime="any" -->

A slider gives values outside its range. {@link limit} moves them back.

```ts file=main.ts
import { limit } from '@fx/lib-barrels';

console.log(limit(12, 0, 10) < 11 && '<b>in range</b>');
```

```text output
<b>in range</b>
```
