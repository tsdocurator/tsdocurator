# Conventions

Rules for the source code of tsdocurator. A lint rule enforces each rule where one exists.

> **The conventions change before the first release (Q-45, 2026-12-28).** The project skill [`tsdocurator-conventions`](../.claude/skills/tsdocurator-conventions/SKILL.md) has all the rules: module folders with role files, typed errors and frozen constants also. A refactor brings the code to them, one package at a time ([`MILESTONES.md`](MILESTONES.md#refactor-to-the-conventions)). `pnpm check:structure` checks each package that has moved. This document has the rules that are true for all the code today. Doc comments have their own document, [`DOC-COMMENTS.md`](DOC-COMMENTS.md).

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

The prefix says how the type is declared, and not what it is. So a reader and a lint rule see it with no type checker. The key of a mapped type (`[K in TKind]`) and an inferred type (`infer U`) are free.

**Enforcement.** The rule `@typescript-eslint/naming-convention`, in `eslint.config.js`. The test `tools/eslint-plugin/test/config.spec.ts` checks the config with one line of code for each case.

Until 2026-12-28, an alias of an object shape had `I`, and another alias had no prefix (Q-45). That rule needed the type checker, so the repository had its own lint rule, `internal/i-prefix`. Both are gone.

### 2.2 Other names

- Classes: `PascalCase`. Functions and variables: `camelCase`. Constants that are part of the public API: `UPPER_SNAKE_CASE`.
- Plugin packages: `@tsdocurator/plugin-<name>` (for example `@tsdocurator/plugin-vue`, `@tsdocurator/plugin-nx`).
- Custom element tags in the site: the `tdc-` prefix, from **t**s**d**o**c**urator.
- Design tokens: dotted, lower case, the WebKrnl rule (`color.surface` → `--ds-color-surface`).

## 3. Writing

- **All written prose** uses ASD-STE100 Simplified Technical English through the `anthropic-skills:ste-writing` skill. This includes documents, READMEs, error messages, CLI output, pull request text, **doc comments** (`/** */`) and **line and block comments** (`//`, `/* */`). Code itself is not prose and does not change.
- **Doc comments** are also structured with the `anthropic-skills:jsdoc-writer` skill (`@fileoverview` blocks, functions, classes, constants, generics, overloads). That skill sets the tags and layout; `ste-writing` sets the words.
- **Every field has its own doc comment**: each member of an interface or a type literal, each class field (also `#private` and `private` fields), each enum member, and each module-level constant or variable. A doc comment on the parent does not replace the doc comment of a field. The internal lint rule `internal/field-docs` enforces this rule. To give the members of an inline object type a doc comment, make it a named interface.

## 4. Documents

- Each package has a `README.md` (what it is, and its reference) and a `getting-started.md` (one small task, from start to end). The root has a `howto.md` with a short answer for each task. `packages/cli/test/guides.spec.ts` runs the code of the guides and compares the output with the guide.
- Proposals: `P-nnn` in [`PROPOSALS.md`](PROPOSALS.md). Questions: `Q-nn` in [`OPEN-QUESTIONS.md`](OPEN-QUESTIONS.md). Bugs: `B-nnn` in [`BUGS.md`](BUGS.md). Fixes: `F-nnn` in [`FIXES.md`](FIXES.md). Milestones: `M<n>` in [`MILESTONES.md`](MILESTONES.md).
- Dates are ISO 8601 (`2026-10-10`).

## 5. The project name

The project is **tsdocurator**, always in lower case (Q-21, owner, 2026-12-26). The packages are in the scope `@tsdocurator`. The short form in CSS classes, elements and layers is `tdc`. Before this date the project had the placeholder name `altjsdoc` and the prefix `ajd-`, which older commits still show. [`NAMES.md`](NAMES.md) has the history.
