# Conventions

Rules for the source code of tsdocurator. A lint rule enforces each rule where one exists.

> **The conventions change before the first release (Q-45, 2026-12-28).** The target is in the project skill [`tsdocurator-conventions`](../.claude/skills/tsdocurator-conventions/SKILL.md): module folders with role files, `T` for type aliases, typed errors and frozen constants. This document has the rules that the lint enforces today. [`conflicts.md`](../.claude/skills/tsdocurator-conventions/references/conflicts.md) says where the two differ. Doc comments have their own document, [`DOC-COMMENTS.md`](DOC-COMMENTS.md).

## 1. Package manager

The repository uses **pnpm** (workspace in `pnpm-workspace.yaml`). Do not commit `package-lock.json` or `yarn.lock`.

## 2. Naming

### 2.1 The `I` prefix

An **interface** or **type alias** whose type is an *object shape* gets the `I` prefix: `IJSDoclet`, `ITypeData`, `IDocModel`, `IRunnerSession`.

An object shape is a type assignable to `Record<PropertyKey, unknown>`: it has named properties. (The planning discussion said `Record<unknown, unknown>`. That is not a valid TypeScript type, because a key must extend `PropertyKey`, so the rule uses `PropertyKey`.)

No prefix for:

| Kind                               | Example                                             |
| ---------------------------------- | --------------------------------------------------- |
| Function types                     | `type Emit = (path: string, data: Uint8Array) => void` |
| Array and tuple types              | `type Diagnostics = readonly IDiagnostic[]`         |
| Unions of literals and primitives  | `type SymbolKind = 'class' \| 'interface' \| …`     |
| Branded or aliased primitives      | `type SymbolId = string & { readonly __brand: 'SymbolId' }` |
| Classes                            | `class JSDocParser`, `class BlockJSDoc`             |

Edge cases:

- An interface with a call signature *and* properties (a callable object) is an object shape: `ITagRenderer`.
- A union of object shapes is an object shape: `type IInlineNode = ILinkNode | ICodeNode | ITextNode`.
- A mapped or `Record<K, V>` alias is an object shape: `type ISymbolTable = Record<SymbolId, ITypeData>`.
- A generic alias takes the prefix from what it resolves to for the usual arguments.

**Enforcement.** The internal lint rule `internal/i-prefix` (in `tools/eslint-plugin`) enforces the prefix on interfaces and type aliases. It reads the resolved type, because the built-in `@typescript-eslint/naming-convention` rule cannot tell an object alias from a function alias or a union alias. It also reports the prefix on a type that is not an object shape.

### 2.2 Other names

- Classes, enums and type parameters: `PascalCase`. Functions and variables: `camelCase`. Constants that are part of the public API: `UPPER_SNAKE_CASE`.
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
