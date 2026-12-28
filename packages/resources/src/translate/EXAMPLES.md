# Examples: the translation of a document

A translator gets the parts of a document: one paragraph, one heading or one list item at a time.

## Show a page with a part that has no translation

<!-- example id="resources/translate" runtime="none" -->

`documentParts` gives the texts for a translation catalog. A part with no translation stays in the source language, and gets a mark for the reader and for a screen reader.

```ts file=main.ts
import { documentParts, renderMarkdown } from '@tsdocurator/resources';

const source = '# The queue\n\nAdd a value.\n\nTake a value.\n';
console.log(documentParts(source));

const french = new Map([
  ['The queue', 'La file'],
  ['Add a value.', 'Ajoutez une valeur.'],
]);
const { html, parts } = renderMarkdown(source, {
  translation: {
    of: (text) => french.get(text),
    attributes: { lang: 'en' },
    note: 'Not translated',
  },
});
console.log(html.trim());
console.log(parts);
```

```text output
[ 'The queue', 'Add a value.', 'Take a value.' ]
<h1 id="the-queue">La file</h1>
<p>Ajoutez une valeur.</p>
<p lang="en" data-untranslated="Not translated">Take a value.</p>
{ translated: 2, untranslated: 1 }
```

## See that a translation is old

<!-- example id="resources/source-hash" runtime="none" -->

A translated file has the hash of its source in `sourceHash`. The hash changes with the text, and spaces at the end do not matter.

```ts file=main.ts
import { documentHash } from '@tsdocurator/resources';

const hash = documentHash('The queue', 'Add a value.\n');
console.log(hash === documentHash('The queue', 'Add a value.'));
console.log(hash === documentHash('The queue', 'Add two values.'));
```

```text output
true
false
```
