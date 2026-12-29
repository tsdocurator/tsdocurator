# JS/TSDoc: a manifesto and a convention

- **Status:** draft 1, for review. **Date:** 2026-12-28.
- **For:** each person who writes a doc comment in JavaScript or TypeScript, and each person who writes a tool that reads one.
- **Tools:** the convention needs no tool of this project. tsdocurator is the reference implementation, and the last section says what it does not do yet.

## Why this document exists

JavaScript has three standards for a doc comment, and all of them use `/** */`:

| Standard | It is good at                                                     | It has no answer for                                                                  |
| -------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| JSDoc    | Tags for nearly everything, and types for plain JavaScript        | Many names for one thing, and no strict grammar                                       |
| TSDoc    | A strict grammar, release tags, a config file for new tags        | Types in braces, plain JavaScript, a summary tag, overloads with a readable reference |
| Javadoc  | Precise references, inherited comments, a check of the comments   | Modules, functions outside a class, types in JavaScript                               |

So the same comment can be correct in the editor, an error in the linter, and incomplete on the page. A writer must know the rules of each tool.

This convention joins the three. It takes the model from Javadoc, the names from JSDoc, and the strict grammar from TSDoc. Where the three have no rule, it takes the rule of tsdocurator, because that rule works on real projects.

## The manifesto

1. **A comment is for a reader who cannot see the code.** It says what the code is for, when to use it, and what can go wrong. It does not repeat the code.
2. **The code owns the types. The comment owns the meaning.** The comment does not repeat a fact that the compiler knows. When the two disagree, the compiler is right.
3. **One meaning has one tag.** A tool reads all the old names. A writer uses one of them.
4. **One thing has one reference.** The same text finds a class, a member or an overload in the editor, the linter and the page.
5. **A tool reports each text that it does not show.** For an unknown tag, it gives a warning, and the page shows the text of the tag.
6. **A comment belongs to no tool.** A project can add tags. It declares them in a file that each tool can read.
7. **An example is code.** It has a name, it is complete, and a reader can copy it.
8. **A comment has a structure.** People search it, translate it and compare it between versions, so its parts have names and a fixed order.
9. **A member can inherit its comment.** A member that overrides a documented member needs no comment of its own.
10. **Use plain words.** Write short sentences in the active voice. Use one name for one thing, and no words of advertising.

## The shape of a comment

A doc comment starts with `/**`, stands directly before its declaration, and has two parts: the **body** and the **block tags**. The body is the text before the first block tag.

A comment has one of two forms. They mean the same.

**The short form** is for a declaration that one line explains, such as a field:

```ts
/** The number of jobs that run at the same time. Default: `4`. */
readonly concurrency?: number;
```

**The long form** names each part:

````ts
/**
 * @summary Adds a job to the queue, and starts it when a worker is free.
 *
 * @description
 * The queue keeps the order of the jobs. It holds a job until {@linkcode Queue#drain} runs, so a
 * caller can add many jobs and wait one time.
 *
 * Use it for work that must not run at the same time. For independent work, use `Promise.all`.
 *
 * @example
 * Example 1: Add one job
 * ```ts
 * const position = queue.add({ name: 'build' });
 * ```
 *
 * @example
 * Example 2: Put an urgent job first
 * ```ts
 * queue.add({ name: 'fix' }, { first: true });
 * ```
 *
 * @template T The type of the result of the job.
 * @param {IJob<T>} job The job. The queue does not change it.
 * @param {IAddOptions} [options={}] Where to put the job.
 * @returns {number} The position of the job, from `0`.
 * @throws {QueueClosedError} When the queue is closed. Make a new queue.
 * @since 1.2.0
 * @see {@linkcode Queue#drain}
 */
````

The rules of the shape:

1. The comment stands on its own lines, above the declaration. In `{ /** The name. */ name: string }`, all on one line, the TypeScript compiler ignores the comment.
2. The text of the body and the text of `@summary` have the same role. Do not write both. When a comment has both, the body is the summary, and `@summary` is the start of the description.
3. The first paragraph of the summary must be enough on its own. Lists, search results and hover cards show only that.
4. A block tag starts its own line. An inline tag stands in braces: `{@link Queue}`.
5. The text is Markdown: paragraphs, lists, tables, code spans, fenced code. A heading in a comment is a part of a page, so do not use it as a title of the comment.
6. A tag in a code span or in fenced code is code.
7. Generics are safe in text: `Promise<T>` keeps its `<T>`. Put them in a code span, because that is easier to read.
8. A line comment (`//`) and a plain block comment (`/* */`) are for the person who changes the code. No tool shows them.

The order of the tags is: `@summary`, `@description`, `@example`, `@template`, `@param`, `@returns`, `@throws`, `@defaultValue`, `@note`, `@deprecated`, `@since`, the release tags, `@see`, `@author`. A tool must accept each order.

## The tags

Write the name in the first column. A tool also reads the names in the second. The case of a name has no effect.

### The text

| Write          | Also read                      | It says                                                                             |
| -------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| `@summary`     | the body                       | What the thing is, in one sentence.                                                 |
| `@description` | `@desc`, `@remarks`, `@classdesc` | What it does, why it exists, and when to use it.                                 |
| `@example`     |                                | One use, with a title and fenced code. See [Examples](#examples).                   |
| `@note`        |                                | A limit or a surprise that the reader must know.                                    |
| `@see`         |                                | A reference, a link or a text, for more to read.                                    |
| `@deprecated`  |                                | Do not use it. The text says what to use in its place.                                   |
| `@since`       |                                | The version that added it. The text is the version only: `@since 1.2.0`.            |
| `@version`     |                                | The version of a file that has its own versions. A library uses `@since`.           |
| `@author`      |                                | Who wrote it. Most projects write it in the comment of a file only.                 |
| `@license`, `@copyright` |                    | The terms of a file with terms of its own, such as a copy from another project.     |
| `@todo`        |                                | Work that is open. The reader sees it, so write it for the reader.                  |
| `@privateRemarks` |                             | A text for the people who change the code. No page shows it.                        |

### The signature

| Write           | Also read                | It says                                                                                       |
| --------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| `@param`        | `@arg`, `@argument`      | One parameter: `@param {number} [size=10] The size of a page.` A dash after the name is optional. |
| `@template`     | `@typeParam`             | One type parameter: `@template T The type of an item.`                                        |
| `@returns`      | `@return`                | What the function gives, and when.                                                            |
| `@throws`       | `@throw`, `@exception`   | One error class and its reason. One tag for each class.                                       |
| `@yields`       | `@yield`                 | What a generator gives at each step.                                                          |
| `@defaultValue` | `@default`               | The value when the caller gives none. Write the value as a code span. The form in braces, `@default {5}`, means the same. |

- Document all the parameters or none. A list with a missing parameter looks like a mistake.
- For a parameter that is an object, `@param {string} options.name` documents one field. When the object has a named type, document the fields on that type.
- No compiler checks `@throws`. List the errors that a caller can handle.

### Who can use it

| Write                    | It says                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `@public`                | A part of the API. This is the default for an export of an entry point.                         |
| `@beta`, `@alpha`, `@experimental` | A part of the API that can change without a major version.                            |
| `@internal`              | Exported for another file of the project only. A tool leaves it out of the public docs.         |
| `@private`, `@protected` | For JavaScript, where the language has no word for it. In TypeScript, use the language.         |
| `@hidden`                | Not in any docs. `@ignore` has the same meaning.                                                |

These tags take no text. Put the reason in the description.

### Tags that TypeScript does not need

TypeScript and modern JavaScript have syntax for these facts. Do not write the tags there: `@abstract`, `@async`, `@class`, `@constructor`, `@enum`, `@extends`, `@function`, `@generator`, `@implements`, `@interface`, `@member`, `@method`, `@name`, `@namespace`, `@override`, `@readonly`, `@static`, `@type`. A tool reads them with no warning, because old code has them.

The text of most of these tags is a name or a relation, such as `@name queue` or `@implements {IQueue}`. The code has the fact, so a page shows it from there. `@type`, `@constant`, `@enum` and `@member` can have a sentence after the type, and that sentence is a part of the description. It is the summary when the comment has no other text:

```js
/** @type {number} The largest number of jobs. */
export const LIMIT = 10;
```

`@decorator` is the exception. A decorator looks like any other function, so the tag tells the reader.

## Types in a comment

| Language   | The type in braces                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| JavaScript | Write it. It is the only place for the type, and the TypeScript compiler reads it from there.                       |
| TypeScript | Optional. A project chooses one style and keeps it. The page always shows the type of the compiler. |
| `@throws`  | Write it in both languages. No compiler knows it.                                                                   |

In JavaScript, `@typedef`, `@property`, `@callback`, `@type`, `@satisfies` and `@import` declare types. Use them only for that.

## References

One syntax, from Javadoc, with the import path of JavaScript in front:

```text
<import path>:<Name>[.<Nested>]#<member>[(<Type>, <Type>)]

Queue                                      a name that this file can see
#add                                       a member of the class around the comment
Queue#add                                  a member of a class
Queue#add(IJob)                            one overload
@scope/pkg/path:Queue#add                  a member of a class of another package
@scope/pkg:                                the module itself
```

| Write                         | It gives                                                                   |
| ----------------------------- | -------------------------------------------------------------------------- |
| `{@link Queue}`               | A link with the name, in the code font.                                    |
| `{@link Queue the queue}`     | A link with your words. `{@link Queue \| the queue}` is the same.          |
| `{@linkcode Queue#add add}`   | A link that is always in the code font.                                    |
| `{@linkplain Queue#add add}`  | A link that is never in the code font.                                     |
| `{@link https://a.example A}` | A link to a web address. The Markdown form `[A](https://a.example)` works also. |
| `{@inheritDoc Base#run}`      | The text of another comment, in this place.                                |

- A tool also reads the older forms: `Queue~add` and `module:path~Queue#add` of JSDoc, and `@scope/pkg!Queue#add` of TSDoc. It can suggest the new form, but it must accept the old one.
- The compiler finds the name first, from the place of the comment, so an import that the file has is enough. When it does not, a tool looks in the entry points, then in the project, then in the workspace.
- When two things have the same name, a tool reports it. It does not choose one.
- Link a name at its first use in a comment. After that, a code span is enough.

## Files and modules

The first comment of a file describes the file when it has one of these tags: `@fileoverview` (also `@file` and `@overview`), `@module`, `@packageDocumentation`. Write `@fileoverview`.

```ts
/**
 * @fileoverview
 * @summary A queue that runs its jobs in order.
 * @description
 * The entry point of the package. {@linkcode Queue} holds the jobs, and {@linkcode runAll} is the
 * short way for a list of them.
 */
```

- A comment with no such tag belongs to the first declaration, even when it is the first text of the file.
- Such a tag above a class or a function is a mistake. A tool reports it, and it keeps the text for the symbol.
- When more than one entry point exports a symbol, `@canonical @scope/pkg/path:` names the import path for the user. The page of the symbol is there. The colon at the end says that the reference is a module.
- The other tags work here also: `@example`, `@throws`, `@note`, `@see`, `@since`, `@deprecated` and the release tags. They speak about the module as a whole.
- The page of a module shows the overview of its barrel, `index.ts`. So write the text for a user there. In the other files, write for the next developer.

## Overloads, inheritance and members

- **Overloads.** Give each overload its own comment, because a caller sees the overloads. The implementation has none. A union type is better than an overload when the result does not change.
- **Inheritance.** A member with no comment gets the comment of the member that it overrides or implements. With `{@inheritDoc}`, you can add your own words to it. A `@param`, a `@returns` or a `@throws` of your own replaces the inherited one, and the others stay.
- **Fields.** Each field has its own comment. The comment of the interface does not replace it, because a hover card and a search result show the field alone.
- **Keys of a constant object.** `export const LIMITS = { … } as const` is an API like an `enum`, so each key has its own comment. The page lists all the keys when at least one of them has a comment. For a table that only the code reads, the comment of the constant is enough.
- **Fields of a `@typedef`.** The text of `@property {number} size The size.` is the comment of the field.
- **Parameter properties.** `constructor(readonly size: number)` declares a field. The `@param size` of the constructor is its comment.

## Examples

````ts
/**
 * @example
 * Example 1: Stop after the first error
 * ```ts
 * await runAll(jobs, { stopOnError: true });
 * ```
 */
````

1. The text before the code is the title. It names the use, for example "Stop after the first error".
2. The code is in a fence with its language. `<caption>` and code with no fence are the older form of JSDoc, and a tool still reads them.
3. The code is complete enough to copy. It uses real names. It does not use `foo`.
4. When the result matters, a comment at the end of the line gives it: `limit(12, 0, 10); // 10`.
5. An example that is longer than about 15 lines goes into a file. `EXAMPLES.md` belongs to the module of its folder, and `queue.example.md` belongs to `queue.ts`.

## A tag of your own

A project can need a tag that nobody defined, such as `@route` or `@rateLimit`. Declare it in a `tsdoc.json` beside the `tsconfig.json`, or in a folder above it. This file comes from TSDoc, so a linter reads it also.

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/tsdoc/v0/tsdoc.schema.json",
  "tagDefinitions": [{ "tagName": "@rateLimit", "syntaxKind": "block" }]
}
```

- Look first for a tag in this document. Do not make a second name for the same meaning.
- Use camelCase, and a name that a reader understands. The page shows `@rateLimit` with the title "Rate limit".
- A project tag cannot change the meaning of a tag of this document.

## The words

- One idea in one sentence. At most 25 words, and 20 for an instruction.
- Active voice and the present tense: "Returns the queue", "The parser reads the file".
- No contraction, no semicolon, and no dash between two parts of a sentence. Make two sentences.
- No "simply", "just", "easily", "powerful" or "robust". Show an example in their place.
- One name for one thing, in all the comments of the project.
- Say what happens at the limits: an empty list, a missing file, a value that is too large.

The rules come from ASD-STE100 Simplified Technical English. They give each text one meaning. This helps people with another first language, and tools that translate.

## What a tool must do

1. **Read all of it.** Accept each name in the tables, in each case and in each order.
2. **Report, and continue.** A problem has a code, a severity, a file and a line. One bad comment never stops the docs.
3. **Show the text.** An unknown tag gives a warning, and the page shows its text under its name.
4. **Prefer the compiler.** Use its types, its defaults and its modifiers.
5. **Report a reference with no target.** Give a warning, and keep its text.
6. **Never run the code** of a comment during a build of the docs.

These are the problems to look for. The names are the codes of tsdocurator:

| Code                                      | The problem                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| `missing-doc`                             | A public symbol has no comment, and inherits none.                         |
| `missing-param`, `unknown-param`          | Some parameters are not documented, or one does not exist.                 |
| `unknown-tag`, `wrong-placement`          | Nobody defined the tag, or it stands in the wrong place.                   |
| `missing-name`, `unexpected-content`      | A `@param` has no name, or a tag such as `@internal` has text.             |
| `unclosed-inline-tag`, `unclosed-code-fence`, `unclosed-type` | A part has no end, so it takes the text after it.      |
| `unresolved-link`, `ambiguous-link`, `malformed-reference` | A reference finds nothing, finds two things, or is not a reference. |
| `no-inherit-source`                       | `{@inheritDoc}` has nothing to inherit.                                    |
| `misplaced-overview`, `hidden-comment`    | A file tag is on a symbol, or a comment is where no reader sees it.        |
| `reference-syntax`                        | A reference has an older form. This is a suggestion.                       |

## What tsdocurator does not do yet

These parts of tsdocurator do not obey the manifesto yet. A build with each one gave this result:

| Part                                                                                | Today                                                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `@hidden` and `@ignore`                                                             | The symbol stays in the docs. Only `@internal` works, with `visibility: 'public'`. |
| Private members, and declarations with no `export`                                  | No page shows them.                                      |
| The overview of a file whose symbols all have their page at a barrel                | The file has no page, so the site does not show it.                 |

## Sources

- [Documentation comment specification for the standard doclet](https://docs.oracle.com/en/java/javase/21/docs/specs/javadoc/doc-comment-spec.html) (Javadoc)
- [JSDoc](https://jsdoc.app/)
- [TSDoc](https://tsdoc.org/)
- [The JSDoc that TypeScript reads](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html)
- [ASD-STE100 Simplified Technical English](https://asd-ste100.org)
- The definitions in this repository: [`tags.ts`](../packages/core/src/doctree/tags/tags.ts) and [`reference.ts`](../packages/core/src/doctree/reference/reference.ts)
