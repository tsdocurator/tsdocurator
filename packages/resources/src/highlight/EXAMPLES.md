# Examples: the syntax colors

`highlightCode` gives HTML with one class for each kind of word. The theme gives the colors, so light and dark pages use the same HTML.

## Color a line of code

<!-- example id="resources/highlight" runtime="none" -->

A language that is not known gives the code as plain text, with the characters of HTML escaped.

```ts file=main.ts
import { highlightCode } from '@tsdocurator/resources';

console.log(highlightCode('const size: number = 3;', 'ts'));
console.log(highlightCode('a < b', 'not-a-language'));
```

```text output
<span class="tdc-keyword">const</span> <span class="tdc-param">size</span>: <span class="tdc-type">number</span> = <span class="tdc-number">3</span>;
a &lt; b
```
