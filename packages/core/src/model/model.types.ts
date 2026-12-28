/**
 * @fileoverview
 * @summary The types of the extracted model: symbols, signatures, decorators, modules and projects.
 * @description
 * The extractor (milestone M2) reads one TypeScript program and writes an
 * {@linkcode IProjectExtraction}: the modules of the project, the symbols they declare, and
 * the problems it found. This is the tsdocurator equivalent of the Javadoc
 * `javax.lang.model.element` API. All values are plain data, so a worker can send them and
 * a file can store them.
 *
 * ```text
 *   IProjectExtraction
 *   +-- modules: IModuleExtraction[]      one for each source file
 *   |   +-- exports: IExportEntry[]       name --> symbol id (or an outside module)
 *   |   +-- reexports: IReexport[]        export * / export {..} from / export * as ns
 *   +-- symbols: Record<TSymbolId, ITypeData>
 *       +-- kind, modifiers, signatures, type, members, decorators, doc, source
 * ```
 *
 * Symbol ids in M2 are provisional: the module part is the path of the source file. The
 * linker (milestone M4) gives each symbol its final id at its canonical import path.
 *
 * @example
 * Read the classes of a project
 * ```ts
 * const classes = Object.values(extraction.symbols).filter((symbol) => symbol.kind === 'class');
 * ```
 *
 * @see [Section 7: The model](/docs/ARCHITECTURE.md)
 * @author MathAid
 */

import type { IDocComment, IDocDiagnostic } from '../doctree/doctree.types.ts';

/**
 * @summary The id of a symbol, in the reference form of section 7.1 of the architecture.
 * @description
 * In milestone M2 the module part is the path of the declaring file, relative to the
 * project, for example `src/collections/priority-queue.ts:PriorityQueue#enqueue`. Instance
 * members follow `#`. Static members, namespace members and enum members follow `.`.
 * @public
 */
export type TSymbolId = string;

/**
 * @summary The kind of a symbol, from the symbol legend of the design.
 * @description
 * The extractor makes all kinds except `package`, `module-ts`, `module-js`, `directory`
 * and `keyword`: the module tree (milestone M3) makes the first four, and the site uses
 * `keyword` for keywords in code. A type alias of a union is a `union`, and a type alias
 * of an object type is an `object`. A variable with an array value is an `array`, and a
 * variable with an object value is an `object`.
 * @public
 */
export type TSymbolKind =
  | 'package'
  | 'module-ts'
  | 'module-js'
  | 'directory'
  | 'namespace'
  | 'class'
  | 'interface'
  | 'type-alias'
  | 'enum'
  | 'enum-member'
  | 'function'
  | 'method'
  | 'generator'
  | 'constructor'
  | 'accessor'
  | 'field'
  | 'parameter'
  | 'variable'
  | 'type-parameter'
  | 'decorator'
  | 'keyword'
  | 'array'
  | 'object'
  | 'union';

/**
 * @summary A modifier of a symbol, shown as a badge in the design.
 * @description
 * `private` is set for the `private` keyword and for a `#private` name. `readonly` is also
 * set for an accessor with a getter and no setter. `exported` is set for a symbol that its
 * module exports.
 * @public
 */
export type TModifier =
  'private' | 'protected' | 'public' | 'static' | 'readonly' | 'abstract' | 'async' | 'exported';

/**
 * @summary A place in a source file.
 * @public
 */
export interface ISourceLocation {
  /** The path of the file, relative to the folder of the project config, with `/` separators. */
  readonly file: string;
  /** The line number, from 1. */
  readonly line: number;
  /** The column number, from 1. */
  readonly column: number;
}

/**
 * @summary A type, as the source writes it or as the checker infers it.
 * @public
 */
export interface ITypeText {
  /** The text of the type. */
  readonly text: string;
  /** `true` when the source writes the type, `false` when the checker inferred it. */
  readonly written: boolean;
  /** The names in a written type that the checker resolved, so a page can link them. An inferred type has none. */
  readonly references?: readonly ITypeReference[];
}

/**
 * @summary A name inside a type text and the symbol it refers to.
 * @description
 * `start` and `end` are offsets in the `text` of the {@linkcode ITypeText}. In an
 * extraction, `target` is a provisional symbol id. In the linked model, it is a symbol
 * reference.
 * @public
 */
export interface ITypeReference {
  /** The offset of the first character of the name in the type text. */
  readonly start: number;
  /** The offset after the last character of the name in the type text. */
  readonly end: number;
  /** The symbol, when the project declares it. */
  readonly target?: TSymbolId;
  /** The package path of the declaration, when it is outside the project. */
  readonly external?: string;
  /** The provisional id of a symbol in another project of the workspace, with an absolute file path. The linker turns it into a reference and removes it. */
  readonly foreign?: string;
}

/**
 * @summary One reference in a doc comment, such as the target of `{@link}` or `@see`, with what the checker found.
 * @description
 * The extractor lists every reference of the doc comments of a symbol or a module. `at`
 * is the source offset of the tag, which is also the `range.start` of the inline or block
 * tag node, so a page can find the node. When the checker resolves the reference,
 * `target` (a project symbol) or `external` is set. The linker resolves the others.
 * @public
 */
export interface ILinkResolution {
  /** The source offset of the tag: the `{` of an inline tag or the `@` of a block tag. */
  readonly at: number;
  /** The file of the comment, relative to the folder of the project config. */
  readonly file: string;
  /** The line of the tag, from 1. */
  readonly line: number;
  /** The column of the tag, from 1. */
  readonly column: number;
  /** The reference as written. */
  readonly text: string;
  /** The symbol that the checker resolved, when the project declares it. */
  readonly target?: TSymbolId;
  /** The package path of the declaration that the checker resolved, when it is outside the project. */
  readonly external?: string;
  /** The provisional id of a symbol in another project of the workspace, with an absolute file path. The linker turns it into a reference and removes it. */
  readonly foreign?: string;
}

/**
 * @summary A type parameter, such as the `T extends object = {}` of a generic.
 * @public
 */
export interface ITypeParameter {
  /** The name, for example `T`. */
  readonly name: string;
  /** The text of the constraint after `extends`, when there is one. */
  readonly constraint?: string;
  /** The text of the default after `=`, when there is one. */
  readonly default?: string;
}

/**
 * @summary A JSON value: the static value of a decorator argument.
 * @public
 */
export type TJsonValue = string | number | boolean | null | readonly TJsonValue[] | IJsonObject;

/**
 * @summary A JSON object: the static value of an object literal.
 * @public
 */
export interface IJsonObject {
  /** The value of each key. */
  readonly [key: string]: TJsonValue;
}

/**
 * @summary One argument of a decorator call.
 * @public
 */
export interface IDecoratorArgument {
  /** The argument as written. */
  readonly text: string;
  /** The value, when the extractor can compute it without running the code. */
  readonly value?: TJsonValue;
}

/**
 * @summary One use of a decorator, such as `@Component({ selector: 'x' })`.
 * @public
 */
export interface IDecoratorUsage {
  /** The decorator expression as written, without `@` and without the arguments, for example `Component`. */
  readonly name: string;
  /** The id of the declaration of the decorator, when it is in the project. */
  readonly target?: TSymbolId;
  /** The arguments, when the decorator is a call. Empty for a decorator with no call. */
  readonly arguments: readonly IDecoratorArgument[];
}

/**
 * @summary One parameter of a signature.
 * @public
 */
export interface IParameter {
  /** The name, or the binding pattern as written, for example `{ a, b }`. */
  readonly name: string;
  /** The type of the parameter. */
  readonly type: ITypeText;
  /** `true` for a parameter with `?` or with a default value. */
  readonly optional: boolean;
  /** `true` for a rest parameter, `...values`. */
  readonly rest: boolean;
  /** The default value as written, when there is one. */
  readonly defaultValue?: string;
  /** The decorators of the parameter. */
  readonly decorators: readonly IDecoratorUsage[];
}

/**
 * @summary One signature of a function, method or constructor. An overload has one signature for each declaration.
 * @public
 */
export interface ISignature {
  /** The type parameters of the signature. */
  readonly typeParameters: readonly ITypeParameter[];
  /** The parameters, in order. */
  readonly parameters: readonly IParameter[];
  /** The return type. A constructor has none. */
  readonly returnType?: ITypeText;
  /** The parsed doc comment of this declaration, when an overload has its own. */
  readonly doc?: IDocComment;
  /** The declaration as written, up to its body. */
  readonly text: string;
  /** The place of the declaration. */
  readonly source: ISourceLocation;
}

/**
 * @summary The `extends` and `implements` clauses of a class or an interface.
 * @public
 */
export interface IHeritage {
  /** The types after `extends`, as written, with their references. */
  readonly extends: readonly ITypeText[];
  /** The types after `implements`, as written, with their references. */
  readonly implements: readonly ITypeText[];
}

/**
 * @summary One symbol of the project: a class, a function, a member, a variable and so on.
 *
 * @description
 * The members that a symbol has depend on its kind. Functions, methods and constructors
 * have `signatures` (one for each overload). Variables, fields, accessors and type
 * aliases have `type`. Classes, interfaces, enums, namespaces and object types have
 * `members`, as ids. Enum members and constants with a simple value have `value`.
 *
 * @example
 * Example 1: The methods of a class
 * ```ts
 * const queue = extraction.symbols['src/collections/priority-queue.ts:PriorityQueue'];
 * const methods = queue?.members?.map((id) => extraction.symbols[id]).filter((m) => m?.kind === 'method');
 * ```
 *
 * @example
 * Example 2: The default value of a parameter
 * ```ts
 * symbol.signatures?.[0]?.parameters.find((p) => p.name === 'fill')?.defaultValue; // "' '"
 * ```
 *
 * @public
 */
export interface ITypeData {
  /** The id of the symbol. */
  readonly id: TSymbolId;
  /** The name of the symbol, for example `enqueue`. */
  readonly name: string;
  /** The kind of the symbol. */
  readonly kind: TSymbolKind;
  /** The modifiers, in the order of the {@linkcode TModifier} type. */
  readonly modifiers: readonly TModifier[];
  /** The id of the symbol that holds this one: the class of a member, the namespace of a function. */
  readonly parent?: TSymbolId;
  /** The type parameters of a class, an interface or a type alias. */
  readonly typeParameters?: readonly ITypeParameter[];
  /** The signatures of a function, a method or a constructor, and the call signatures of an interface. */
  readonly signatures?: readonly ISignature[];
  /** The type of a variable, a field, an accessor or a type alias. */
  readonly type?: ITypeText;
  /** The value of an enum member or of a constant, as written or as computed. */
  readonly value?: string;
  /** The `extends` and `implements` clauses of a class or an interface. */
  readonly heritage?: IHeritage;
  /** The ids of the members, in source order. */
  readonly members?: readonly TSymbolId[];
  /** The decorators of the declaration. */
  readonly decorators: readonly IDecoratorUsage[];
  /** The parsed doc comment of the declaration. */
  readonly doc?: IDocComment;
  /** The declaration as written, up to its body. */
  readonly text: string;
  /** The place of the declaration. */
  readonly source: ISourceLocation;
  /** The references in the doc comments of the symbol and of its signatures. */
  readonly links: readonly ILinkResolution[];
}

/**
 * @summary One name that a module exports.
 * @public
 */
export interface IExportEntry {
  /** The exported name. `default` for a default export. */
  readonly name: string;
  /** The id of the symbol, when it is declared in the project. */
  readonly target?: TSymbolId;
  /** The module that declares the symbol, when it is outside the project, for example `node:fs`. */
  readonly external?: string;
  /** The project file of a whole module that the name exports, as in `export * as text from './text.ts'`. */
  readonly module?: string;
  /** `true` when the module declares the symbol itself, `false` when it re-exports it. */
  readonly local: boolean;
}

/**
 * @summary One re-export statement of a module, as written.
 * @description
 * The module tree (milestone M3) uses these statements to find barrels. `names` is empty
 * for `export * from`. `namespace` is set for `export * as name from`.
 * @public
 */
export interface IReexport {
  /** The module specifier as written, for example `./collections/index.ts`. */
  readonly specifier: string;
  /** The project file that the specifier resolves to, when it is in the project. */
  readonly file?: string;
  /** The re-exported names, as `exported` and `original` pairs. Empty for `export *`. */
  readonly names: readonly IReexportName[];
  /** The namespace name of `export * as name from`. */
  readonly namespace?: string;
  /** `true` for `export type`. */
  readonly typeOnly: boolean;
}

/**
 * @summary One name of an `export { a as b } from` statement.
 * @public
 */
export interface IReexportName {
  /** The name that the module exports, `b` in `a as b`. */
  readonly exported: string;
  /** The name in the other module, `a` in `a as b`. */
  readonly original: string;
}

/**
 * @summary One source file of the project and what it exports.
 * @public
 */
export interface IModuleExtraction {
  /** The path of the file, relative to the folder of the project config, with `/` separators. */
  readonly file: string;
  /** `module-ts` for a TypeScript file, `module-js` for a JavaScript file. */
  readonly kind: 'module-ts' | 'module-js';
  /** The file overview: the first doc comment with `@fileoverview`, `@file`, `@module` or `@packageDocumentation`. */
  readonly doc?: IDocComment;
  /** The names that the module exports, in the order the checker lists them. */
  readonly exports: readonly IExportEntry[];
  /** The re-export statements, in source order. */
  readonly reexports: readonly IReexport[];
  /** The references in the file overview. */
  readonly links: readonly ILinkResolution[];
}

/**
 * @summary One compiler problem of a project.
 * @public
 */
export interface IProgramDiagnostic {
  /** The TypeScript error number, for example `2322`. */
  readonly code: number;
  /** The message of the compiler. */
  readonly message: string;
  /** The place of the problem, when it is in a file. */
  readonly source?: ISourceLocation;
}

/**
 * @summary A problem in a `tsdoc.json` file, for example a tag with no valid `tagName`.
 * @public
 */
export interface ITagFileProblem {
  /** The path of the file, relative to the folder of the project config. It can start with `../`. */
  readonly file: string;
  /** The text for the user. */
  readonly message: string;
}

/**
 * @summary A doc comment problem, with the file that has the comment.
 * @public
 */
export interface IDocProblem {
  /** The problem that the comment parser reported. Its range is an offset in `file`. */
  readonly diagnostic: IDocDiagnostic;
  /** The path of the file, relative to the folder of the project config. */
  readonly file: string;
  /** The line of the problem, from 1. */
  readonly line: number;
  /** The column of the problem, from 1. */
  readonly column: number;
}

/**
 * @summary What the extractor read from one project.
 *
 * @description
 * `status` is `failed` when the program has compile errors. A failed project has its
 * errors in `diagnostics` and no modules or symbols: tsdocurator documents only clean
 * projects (A-03 in `docs/ASSUMPTIONS.md`).
 *
 * @example
 * Example 1: Report a failed project
 * ```ts
 * if (extraction.status === 'failed') {
 *   for (const problem of extraction.diagnostics) console.error(problem.source?.file, problem.message);
 * }
 * ```
 *
 * @example
 * Example 2: Count the exported symbols
 * ```ts
 * Object.values(extraction.symbols).filter((symbol) => symbol.modifiers.includes('exported')).length;
 * ```
 *
 * @public
 */
export interface IProjectExtraction {
  /** The path of the project config, as the caller gave it. */
  readonly project: string;
  /** The version of the TypeScript that read the project. */
  readonly typescriptVersion: string;
  /** `documented` for a clean project, `failed` for a project with compile errors. */
  readonly status: 'documented' | 'failed';
  /** The compile errors. Empty for a documented project. */
  readonly diagnostics: readonly IProgramDiagnostic[];
  /** The problems in doc comments. */
  readonly docProblems: readonly IDocProblem[];
  /** The problems in the `tsdoc.json` of the project, when there are any. */
  readonly tagProblems?: readonly ITagFileProblem[];
  /** The source files of the project, in the order of the program. */
  readonly modules: readonly IModuleExtraction[];
  /** The symbols, by id. */
  readonly symbols: Readonly<Record<TSymbolId, ITypeData>>;
  /** The folders of the compiler options, to map built entry points back to source (milestone M3). */
  readonly layout: ICompilerLayout;
}

/**
 * @summary The source and output folders of a project config.
 * @description
 * Each path is relative to the folder of the project config, with `/` separators. A
 * folder that the config does not set is not there. The module tree uses these folders
 * to map an `exports` target such as `./dist/index.js` back to `src/index.ts`.
 * @public
 */
export interface ICompilerLayout {
  /** The `rootDir` option: the folder of the source files. */
  readonly rootDir?: string;
  /** The `outDir` option: the folder of the built JavaScript files. */
  readonly outDir?: string;
  /** The `declarationDir` option: the folder of the built declaration files. */
  readonly declarationDir?: string;
}
