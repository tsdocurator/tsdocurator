/**
 * @fileoverview
 * @summary The constants of the symbols.
 * @description
 * Each list is frozen. Its type in the types file comes from it, so there is one list for each kind of value.
 * @author MathAid
 */

/**
 * @summary The kinds of a symbol, by name.
 * @description
 * The type {@linkcode TSymbolKind} is a value of this list. Compare the kind of a symbol with a name of
 * the list, so a spelling mistake is a compile error.
 *
 * @example
 * Find the classes of a project
 * ```ts
 * const classes = Object.values(extraction.symbols).filter(
 *   (symbol) => symbol.kind === SYMBOL_KIND.CLASS,
 * );
 * ```
 * @public
 */
export const SYMBOL_KIND = Object.freeze({
  /** A package. The module tree makes it. */
  PACKAGE: 'package',
  /** A TypeScript module. */
  MODULE_TS: 'module-ts',
  /** A JavaScript module. */
  MODULE_JS: 'module-js',
  /** A folder with no barrel. The module tree makes it. */
  DIRECTORY: 'directory',
  /** A namespace. */
  NAMESPACE: 'namespace',
  /** A class. */
  CLASS: 'class',
  /** An interface. */
  INTERFACE: 'interface',
  /** A type alias that is not a union and not an object type. */
  TYPE_ALIAS: 'type-alias',
  /** An enum. */
  ENUM: 'enum',
  /** A member of an enum. */
  ENUM_MEMBER: 'enum-member',
  /** A function. */
  FUNCTION: 'function',
  /** A method of a class, an interface or an object. */
  METHOD: 'method',
  /** A generator function or a generator method. */
  GENERATOR: 'generator',
  /** A constructor, or a construct signature. */
  CONSTRUCTOR: 'constructor',
  /** A getter, a setter, or both. */
  ACCESSOR: 'accessor',
  /** A field of a class, an interface or an object. */
  FIELD: 'field',
  /** A parameter. */
  PARAMETER: 'parameter',
  /** A variable or a constant. */
  VARIABLE: 'variable',
  /** A type parameter. */
  TYPE_PARAMETER: 'type-parameter',
  /** A function that is a decorator. */
  DECORATOR: 'decorator',
  /** A keyword in code. Only the site uses it. */
  KEYWORD: 'keyword',
  /** A variable with an array value. */
  ARRAY: 'array',
  /** A variable with an object value, or a type alias of an object type. */
  OBJECT: 'object',
  /** A type alias of a union. */
  UNION: 'union',
} as const);

/**
 * @summary The modifiers of a symbol, by name.
 * @description
 * The type {@linkcode TModifier} is a value of this list. The site shows each modifier as a badge.
 *
 * @example
 * Skip the private members
 * ```ts
 * members.filter((member) => !member.modifiers.includes(MODIFIER.PRIVATE));
 * ```
 * @public
 */
export const MODIFIER = Object.freeze({
  /** The `private` keyword, or a `#private` name. */
  PRIVATE: 'private',
  /** The `protected` keyword. */
  PROTECTED: 'protected',
  /** The `public` keyword. */
  PUBLIC: 'public',
  /** A static member. */
  STATIC: 'static',
  /** The `readonly` keyword, or an accessor with no setter. */
  READONLY: 'readonly',
  /** An abstract class or member. */
  ABSTRACT: 'abstract',
  /** An async function. */
  ASYNC: 'async',
  /** The module of the symbol exports it. */
  EXPORTED: 'exported',
} as const);

/**
 * @summary The severities of a diagnostic, by name.
 * @description
 * The type {@linkcode TSeverity} is a value of this list. The comment parser and the discovery of the
 * workspace use only the first two.
 *
 * @example
 * Stop when the model has an error
 * ```ts
 * const failed = model.diagnostics.some(({ severity }) => severity === SEVERITY.ERROR);
 * ```
 * @public
 */
export const SEVERITY = Object.freeze({
  /** A problem that makes the result wrong. The command ends with exit code 1. */
  ERROR: 'error',
  /** A problem that the reader can see on the page. */
  WARNING: 'warning',
  /** A suggestion. */
  INFO: 'info',
} as const);
