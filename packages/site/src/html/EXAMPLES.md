# Examples: the escapes

Every text of a model goes through these functions before it is in a page.

## Put a text and an address into HTML

<!-- example id="site/html" runtime="none" -->

An address with a scheme that runs code becomes `#`.

```ts file=main.ts
import { escapeHtml, escapeUrl } from '@tsdocurator/site';

console.log(escapeHtml('Map<string, "a" & "b">'));
console.log(escapeUrl('guide.html?a=1&b=2'));
console.log(escapeUrl('java\tscript:alert(1)'));
```

```text output
Map&lt;string, &quot;a&quot; &amp; &quot;b&quot;&gt;
guide.html?a=1&amp;b=2
#
```
