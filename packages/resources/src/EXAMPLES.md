# Examples: `@tsdocurator/resources`, the ids of headings

One function gives the id of a heading, so a link to a section works on the site and on GitHub.

## Make a link to a section

<!-- example id="resources/heading-id" runtime="none" -->

The letters of each language stay. Punctuation goes away, and a space becomes a hyphen.

```ts file=main.ts
import { slugify } from '@tsdocurator/resources';

for (const heading of ['What is new in 2.0?', 'The `Queue` class', 'Démarrer ici']) {
  console.log(`[${heading}](#${slugify(heading)})`);
}
```

```text output
[What is new in 2.0?](#what-is-new-in-20)
[The `Queue` class](#the-queue-class)
[Démarrer ici](#démarrer-ici)
```
