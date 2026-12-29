# Conventions

These are the rules for the source code of tsdocurator. A lint rule checks a rule where that is possible.

> `pnpm check:structure` checks the layout: module folders with role files, typed errors and frozen constants (Q-45). Doc comments have their own document, [`DOC-COMMENTS.md`](DOC-COMMENTS.md).

## 1. Package manager

The repository uses **pnpm** (workspace in `pnpm-workspace.yaml`). Do not commit `package-lock.json` or `yarn.lock`.

## 2. Naming

### 2.1 The prefixes `I` and `T`

| Thing          | Prefix                       | Example                                                          |
| -------------- | ---------------------------- | ---------------------------------------------------------------- |
| Interface      | `I`                          | `interface IDocModel { … }`                                      |
| Type alias     | `T`, for each kind of type   | `type TSymbolKind = 'class' \| 'interface'`, `type TInlineNode = ILinkNode \| ITextNode` |
| Type parameter | `T` alone, or `T` and a name | `<T>`, `<TKey, TValue>`                                          |
| Class          | none                         | `class JSDocParser`                                              |

The prefix shows how the code declares the type, so a lint rule needs no type checker for it. The key of a mapped type (`[K in TKind]`) and an inferred type (`infer U`) can have any name.

**Enforcement.** The rule `@typescript-eslint/naming-convention`, in `eslint.config.js`. The test `tools/eslint-plugin/test/config.spec.ts` checks the config with one line of code for each case.

Until 2026-12-28, an alias of an object shape had `I`, and another alias had no prefix (Q-45). That rule needed the type checker, so the repository had its own lint rule, `internal/i-prefix`. Both are gone.

### 2.2 Other names

- Classes: `PascalCase`. Functions and variables: `camelCase`. Constants that are part of the public API: `UPPER_SNAKE_CASE`.
- Plugin packages: `@tsdocurator/plugin-<name>` (for example `@tsdocurator/plugin-vue`, `@tsdocurator/plugin-nx`).
- CSS classes in the site: the `tdc-` prefix, from **t**s**d**o**c**urator.
- Design tokens: dotted, lower case, the WebKrnl rule (`color.surface` → `--ds-color-surface`).

## 3. Writing

- **All prose** uses ASD-STE100 Simplified Technical English, with the `ste-writing` skill. This includes documents, READMEs, error messages, CLI output, pull request text, **doc comments** (`/** */`) and **line and block comments** (`//`, `/* */`). Code itself is not prose and does not change.
- **Doc comments** also use the `jsdoc-writer` skill (`@fileoverview` blocks, functions, classes, constants, generics, overloads). That skill gives the tags and their order. The `ste-writing` skill gives the words.
- **Every field has its own doc comment.** A field is a member of an interface or a type literal, a class field (also `#private` and `private`), an enum member, or a constant or variable of a module. A doc comment on the parent does not replace the doc comment of a field. The internal lint rule `internal/field-docs` enforces this rule. To give the members of an inline object type a doc comment, make it a named interface.

- **A comment stands on its own.** It says what is true, and not who decided it. It does not name the number of a section of a document, because the numbers change. It does not name a milestone, because the plan is internal. The number of a decision, such as `Q-41`, does not change, so a comment can name it.

## 4. Documents

- Each package has a `README.md` (what it is, and its reference) and a `getting-started.md` (one small task, from start to end). The root has a `howto.md` with a short answer for each task. `packages/cli/test/guides.spec.ts` runs the code of the guides and compares the output with the guide.
- The plan, the decisions and the risks are internal documents. A number is the number of an entry there. The forms are `P-nnn` (proposal), `Q-nn` (question), `A-nn` (assumption), `R-nn` (risk), `B-nnn` (bug), `F-nnn` (fix) and `M<n>` (milestone).
- Dates are ISO 8601 (`2026-10-10`).

## 5. The project name

The project is **tsdocurator**, always in lower case (Q-21, 2026-12-26). The packages are in the scope `@tsdocurator`. The short form in CSS classes and layers is `tdc`. Before this date the project had the placeholder name `altjsdoc` and the prefix `ajd-`, which older commits still show.
