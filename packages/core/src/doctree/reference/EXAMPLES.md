# Examples: the references

A reference names a declaration, a module or a web address. There is one reader for the forms of Javadoc, TSDoc and JSDoc.

## Read a reference in each form

<!-- example id="core/reference-forms" runtime="any" -->

`formatReference` gives the Javadoc form, which the pages show. A text that is not a reference gives a problem.

```ts file=main.ts
import { formatReference, parseReference } from '@tsdocurator/core/doctree';

for (const text of [
  '@shop/queue!Queue#add',
  'Queue#add:member(1)',
  'module:queue~Queue#add',
  'https://example.com',
  'Queue#',
]) {
  const { reference, problem } = parseReference(text);
  console.log(
    text,
    '->',
    reference === undefined ? problem : `${reference.syntax} ${formatReference(reference)}`,
  );
}
```

```text output
@shop/queue!Queue#add -> tsdoc @shop/queue:Queue#add
Queue#add:member(1) -> javadoc Queue#add:member
module:queue~Queue#add -> jsdoc queue:Queue#add
https://example.com -> url https://example.com
Queue# -> The member name "" is not a name.
```

## Split a link into its target and its label

<!-- example id="core/reference-label" runtime="any" -->

Javadoc and JSDoc put a space before the label. TSDoc puts a vertical bar.

```ts file=main.ts
import { splitLinkContent } from '@tsdocurator/core/doctree';

for (const text of [
  'Queue#add the add method',
  'Queue#add | the add method',
  'Queue#add(job, front)',
]) {
  const { target, label } = splitLinkContent(text);
  console.log(target, '|', label ?? 'no label');
}
```

```text output
Queue#add | the add method
Queue#add | the add method
Queue#add(job, front) | no label
```
