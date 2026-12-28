# Examples: the messages and the translations

A catalog has the translations of one language.

## Format a message in German

<!-- example id="site/translator" runtime="none" -->

The messages are ICU MessageFormat, so each language has its own plural forms.

```ts file=main.ts
import { createTranslator } from '@tsdocurator/site';

const { text, direction } = createTranslator({
  locale: 'de',
  source: 'en',
  catalog: {
    locale: 'de',
    ui: { 'site.footer': '{count, plural, one {# Seite} other {# Seiten}}' },
  },
});
console.log(direction, text('site.footer', { count: 1 }), text('site.footer', { count: 1200 }));
```

```text output
ltr 1 Seite 1.200 Seiten
```

## Update a catalog

<!-- example id="site/catalog" runtime="none" -->

A text that changed keeps its old translation, with the mark `stale`.

```ts file=main.ts
import { extractCatalog, sourceHash } from '@tsdocurator/site';

const old = {
  source: 'Adds a job.',
  hash: sourceHash('Adds a job.'),
  text: 'Fügt einen Auftrag hinzu.',
};
const { catalog, added, stale } = extractCatalog({ locale: 'de', content: { add: old } }, 'de', [
  { key: 'add', text: 'Adds a job to the queue.' },
  { key: 'stop', text: 'Stops the queue.' },
]);
console.log('added:', added.join(), 'stale:', stale.join());
console.log(catalog.content?.['add']?.text, catalog.content?.['add']?.stale);
```

```text output
added: stop stale: add
Fügt einen Auftrag hinzu. true
```
