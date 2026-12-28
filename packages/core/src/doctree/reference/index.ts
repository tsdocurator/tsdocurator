/**
 * @fileoverview
 * @summary Reads and writes references: the targets of `{@link}`, `@see` and similar tags.
 * @description
 * tsdocurator writes references in a Javadoc form (P-030, section 7.1 of
 * `docs/ARCHITECTURE.md`). This file fixes its grammar:
 *
 * ```text
 *   reference  := [ importPath ":" ] [ name { "." name } [ "(" types ")" ] ] [ "#" member [ "(" types ")" ] ]
 *   importPath := a module specifier with no white space, for example
 *                 @scope/pkg/sub, ./local.ts, node:fs (a scheme such as "node:" is kept)
 *   name       := identifier | quoted
 *   member     := identifier | quoted | "[" expression "]"
 *   quoted     := '"' { character | '\"' | '\\' } '"'
 *   types      := [ type { "," type } ]      (each type is kept as written)
 * ```
 *
 * - `@scope/pkg:` with nothing after the colon is a reference to the module itself.
 * - `#member` with no names is a member of the current class.
 * - A parameter list after the last name, as in `format(string)`, picks an overload of a
 *   function. It is not allowed when a `#member` follows.
 * - `default` is the name of a default export.
 * - A symbol with a name that is not an identifier, for example `"my-name"`, is quoted.
 *
 * The parser also reads TSDoc declaration references (`@scope/pkg!Foo#bar:member(1)`),
 * JSDoc namepaths (`module:foo/bar~Baz#qux`) and web addresses, and gives them the same
 * parts. {@linkcode formatReference} writes any reference back in the Javadoc form.
 *
 * @example
 * Read and write a TSDoc reference
 * ```ts
 * const { reference } = parseReference('@strata/core!PriorityQueue#peek');
 * formatReference(reference!); // '@strata/core:PriorityQueue#peek'
 * ```
 *
 * @see [Section 7.1: Symbol references](/docs/ARCHITECTURE.md)
 * @author MathAid
 */

export { formatReference, parseReference, splitLinkContent } from './reference.ts';
export type { ILinkContent, IReferenceResult } from './reference.types.ts';
