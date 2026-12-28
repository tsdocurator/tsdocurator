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

import type { IReference, TReferenceSyntax } from './types.ts';

/**
 * @summary The result of {@linkcode parseReference}.
 * @description
 * `reference` is set when the text is a valid reference. `problem` explains why it is not.
 * @public
 */
export interface IReferenceResult {
  /** The reference, when the text is valid. */
  readonly reference?: IReference;
  /** Why the text is not a valid reference. */
  readonly problem?: string;
}

/**
 * @summary The parts of a reference, before the parser adds its syntax, text and range.
 * @description The same members as {@linkcode IReference}, with no `syntax`, `text` or `range`.
 */
type TReferenceParts = Omit<IReference, 'syntax' | 'text' | 'range'>;

/**
 * @summary The pattern of a JavaScript identifier.
 * @type {RegExp}
 */
const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u;

/**
 * @summary The pattern of a web address, or of a `mailto:` address.
 * @type {RegExp}
 */
const URL_PATTERN = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:)\S+$/i;

/**
 * @summary The schemes whose colon is a part of a module specifier, for example `node:fs`.
 * @type {RegExp}
 */
const SCHEME = /^(?:node|npm|jsr|bun|deno|data|file):/;

/**
 * @summary The characters that open a nested part, such as a parameter list or a type argument.
 * @type {string}
 */
const OPENERS = '([{<';

/**
 * @summary The characters that close a nested part.
 * @type {string}
 */
const CLOSERS = ')]}>';

/**
 * @summary Finds the offsets of a character outside quotes and nested parts.
 * @description
 * Parentheses, brackets, braces and angle brackets make nested parts, so the comma in
 * `Map<string, number>` is not at the top level. The `>` of an arrow (`=>`) does not close
 * a part. A backslash inside quotes escapes the next character. The function returns
 * `undefined` when a quote or a nested part is not closed.
 * @param {string} text The text to scan.
 * @param {string} chars The characters to find.
 * @returns {number[] | undefined} The offsets, in order, or `undefined`.
 */
function topLevel(text: string, chars: string): number[] | undefined {
  const found: number[] = [];
  let depth = 0;
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quoted) {
      if (char === '\\') {
        index += 1;
      } else if (char === '"') {
        quoted = false;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (OPENERS.includes(char)) {
      depth += 1;
    } else if (CLOSERS.includes(char) && !(char === '>' && text[index - 1] === '=')) {
      depth -= 1;
      if (depth < 0) {
        return undefined;
      }
    } else if (depth === 0 && chars.includes(char)) {
      found.push(index);
    }
  }
  return quoted || depth !== 0 ? undefined : found;
}

/**
 * @summary Splits a text at a character outside quotes, brackets and parentheses.
 * @param {string} text The text to split.
 * @param {string} separator One character.
 * @returns {string[] | undefined} The parts, or `undefined` when the text is not balanced.
 */
function splitTop(text: string, separator: string): string[] | undefined {
  const offsets = topLevel(text, separator);
  if (offsets === undefined) {
    return undefined;
  }
  const parts: string[] = [];
  let from = 0;
  for (const offset of offsets) {
    parts.push(text.slice(from, offset));
    from = offset + 1;
  }
  parts.push(text.slice(from));
  return parts;
}

/**
 * @summary Reads one name: an identifier or a quoted name.
 * @param {string} text The name as written.
 * @param {boolean} allowBrackets Accept a `[expression]` member name, kept with its brackets.
 * @returns {string | undefined} The name with no quotes, or `undefined` when it is not valid.
 */
function readName(text: string, allowBrackets: boolean): string | undefined {
  const trimmed = text.trim();
  if (IDENTIFIER.test(trimmed)) {
    return trimmed;
  }
  if (allowBrackets && /^\[.+\]$/.test(trimmed)) {
    return trimmed;
  }
  if (/^"(?:[^"\\]|\\.)+"$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/\\(.)/g, '$1');
  }
  return undefined;
}

/**
 * @summary Writes one name: as written when it is an identifier, else quoted.
 * @param {string} name The name.
 * @param {boolean} allowBrackets Keep a `[expression]` member name as it is.
 * @returns {string} The name in the Javadoc form.
 */
function writeName(name: string, allowBrackets: boolean): string {
  if (IDENTIFIER.test(name) || (allowBrackets && /^\[.+\]$/.test(name))) {
    return name;
  }
  return `"${name.replace(/["\\]/g, '\\$&')}"`;
}

/**
 * @summary Reads a member with an optional parameter list, such as `enqueue(T, number)`.
 * @param {string} text The text after `#`.
 * @returns {Pick<TReferenceParts, 'member' | 'parameters'> | string} The member and its
 * parameter types, or a problem message.
 */
function readMember(text: string): Pick<TReferenceParts, 'member' | 'parameters'> | string {
  let nameText = text;
  let parameters: string[] | undefined;
  const start = text.indexOf('(');
  if (start >= 0) {
    const inside = text.slice(start + 1, -1);
    const parts = inside.trim() === '' ? [] : splitTop(inside, ',');
    if (start === 0 || !text.endsWith(')') || parts === undefined) {
      return `The parameter list of "${text}" is not valid.`;
    }
    nameText = text.slice(0, start);
    parameters = parts.map((part) => part.trim());
  }
  const member = readName(nameText, true);
  if (member === undefined) {
    return `The member name "${nameText}" is not a name.`;
  }
  return parameters === undefined ? { member } : { member, parameters };
}

/**
 * @summary Reads a reference in the Javadoc form of tsdocurator.
 * @param {string} text The reference.
 * @returns {TReferenceParts | string} The parts, or a problem message.
 */
function parseJavadoc(text: string): TReferenceParts | string {
  const colons = topLevel(text, ':');
  if (colons === undefined) {
    return `The reference "${text}" has a quote, bracket or parenthesis that is not closed.`;
  }
  const scheme = SCHEME.exec(text);
  const separators = colons.filter((offset) => scheme === null || offset >= scheme[0].length);
  if (separators.length > 1) {
    return `The reference "${text}" has more than one ":".`;
  }
  const colon = separators[0];
  const importPath = colon === undefined ? undefined : text.slice(0, colon);
  if (importPath !== undefined && (importPath === '' || /\s/.test(importPath))) {
    return `The module "${importPath}" of the reference is not valid.`;
  }
  const rest = colon === undefined ? text : text.slice(colon + 1);
  const hash = topLevel(rest, '#')?.[0];
  const namesText = hash === undefined ? rest : rest.slice(0, hash);
  const path: string[] = [];
  let functionParameters: string[] | undefined;
  if (namesText !== '') {
    const parts = splitTop(namesText, '.') ?? [];
    const last = parts.length - 1;
    for (const [index, part] of parts.entries()) {
      let nameText = part;
      // A parameter list after the last name picks an overload of a function: format(string).
      if (index === last && hash === undefined && part.endsWith(')') && part.indexOf('(') > 0) {
        const read = readMember(part);
        if (typeof read === 'string') {
          return read;
        }
        nameText = part.slice(0, part.indexOf('('));
        functionParameters = [...(read.parameters ?? [])];
      }
      const name = readName(nameText, false);
      if (name === undefined) {
        return `"${part}" in the reference "${text}" is not a name.`;
      }
      path.push(name);
    }
  }
  const base = {
    ...(importPath === undefined ? {} : { importPath }),
    path,
    ...(functionParameters === undefined ? {} : { parameters: functionParameters }),
  };
  if (hash === undefined) {
    return importPath === undefined && path.length === 0 ? 'The reference is empty.' : base;
  }
  const member = readMember(rest.slice(hash + 1));
  return typeof member === 'string' ? member : { ...base, ...member };
}

/**
 * @summary Reads a TSDoc declaration reference, such as `@scope/pkg!Foo#bar:member(1)`.
 * @description
 * The function removes the selectors, such as `:instance` and `:static`. A numeric
 * selector, such as `:1` or `:member(1)`, becomes the overload number. Parentheses around
 * a component, such as `(bar:instance)`, are removed.
 * @param {string} text The reference.
 * @returns {TReferenceParts | string} The parts, or a problem message.
 */
function parseTsdoc(text: string): TReferenceParts | string {
  const bang = text.indexOf('!');
  const importPath = text.slice(0, bang);
  const rest = text
    .slice(bang + 1)
    .replace(/:member\((\d+)\)/g, ':$1')
    .replace(/\(([^()]*)\)/g, (_match, inner: string) => inner);
  let overloadIndex: number | undefined;
  const names: string[] = [];
  let member: string | undefined;
  let afterHash = false;
  for (const token of rest.split(/([.#])/)) {
    if (token === '.' || token === '#') {
      afterHash = afterHash || token === '#';
      continue;
    }
    const [rawName = '', selector] = token.split(':');
    if (selector !== undefined && /^\d+$/.test(selector)) {
      overloadIndex = Number(selector);
    }
    const name = readName(rawName, true);
    if (name === undefined) {
      return `"${rawName}" in the TSDoc reference "${text}" is not a name.`;
    }
    if (afterHash) {
      member = member === undefined ? name : `${member}.${name}`;
    } else {
      names.push(name);
    }
  }
  return {
    ...(importPath === '' ? {} : { importPath }),
    path: names,
    ...(member === undefined ? {} : { member }),
    ...(overloadIndex === undefined ? {} : { overloadIndex }),
  };
}

/**
 * @summary Reads a JSDoc namepath, such as `module:foo/bar~Baz#qux` or `Foo#bar`.
 * @description
 * `module:name` becomes the module specifier. The `.` (static) and `~` (inner)
 * separators become steps of the path, and the name after the last `#` becomes the member.
 * @param {string} text The namepath.
 * @returns {TReferenceParts | string} The parts, or a problem message.
 */
function parseJsdoc(text: string): TReferenceParts | string {
  let rest = text;
  let importPath: string | undefined;
  if (rest.startsWith('module:')) {
    const end = rest.slice(7).search(/[~#]/);
    importPath = end < 0 ? rest.slice(7) : rest.slice(7, 7 + end);
    rest = end < 0 ? '' : rest.slice(7 + end + 1);
    if (importPath === '') {
      return `The module of the JSDoc namepath "${text}" is empty.`;
    }
  }
  const tokens = rest === '' ? [] : rest.split(/([.~#])/);
  const path: string[] = [];
  let member: string | undefined;
  for (let index = 0; index < tokens.length; index += 2) {
    const name = readName(tokens[index] as string, false);
    if (name === undefined) {
      return `"${tokens[index]}" in the JSDoc namepath "${text}" is not a name.`;
    }
    if (tokens[index - 1] === '#' && index === tokens.length - 1) {
      member = name;
    } else {
      path.push(name);
    }
  }
  return {
    ...(importPath === undefined ? {} : { importPath }),
    path,
    ...(member === undefined ? {} : { member }),
  };
}

/**
 * @summary Tells which syntax a reference text uses.
 * @param {string} text The reference.
 * @returns {TReferenceSyntax} The syntax.
 */
function syntaxOf(text: string): TReferenceSyntax {
  if (URL_PATTERN.test(text)) {
    return 'url';
  }
  if (text.startsWith('module:') || (topLevel(text, '~')?.length ?? 0) > 0) {
    return 'jsdoc';
  }
  if ((topLevel(text, '!')?.length ?? 0) > 0) {
    return 'tsdoc';
  }
  return 'javadoc';
}

/**
 * @summary Reads a reference in the Javadoc, TSDoc or JSDoc form, or a web address.
 *
 * @description
 * The function finds the syntax from the text: a web address starts with a scheme and
 * `//` (or `mailto:`), a JSDoc namepath starts with `module:` or has a `~`, a TSDoc
 * reference has a `!`, and every other text is the Javadoc form. It returns the parts of
 * the reference, or a problem message when the text does not match its syntax. The
 * function does not throw and does not resolve the reference.
 *
 * The comment parser calls this function for each `{@link}`, `{@linkcode}`, `{@linkplain}`,
 * `{@value}`, `{@inheritDoc}`, `@see` and `@canonical`. Other tools can call it directly.
 *
 * @example
 * Example 1: The Javadoc form
 * ```ts
 * parseReference('@strata/core/collections:PriorityQueue#enqueue(T)').reference;
 * // { syntax: 'javadoc', importPath: '@strata/core/collections', path: ['PriorityQueue'],
 * //   member: 'enqueue', parameters: ['T'], text: '...', range: { start: 0, end: 50 } }
 * ```
 *
 * @example
 * Example 2: A member of the current class, and a module
 * ```ts
 * parseReference('#peek').reference?.member;          // 'peek'
 * parseReference('node:fs:').reference?.importPath;   // 'node:fs'
 * ```
 *
 * @example
 * Example 3: A text that is not a reference
 * ```ts
 * parseReference('the queue').problem; // '"the queue" in the reference ... is not a name.'
 * ```
 *
 * @param {string} text The reference, with no white space before or after it.
 * @param {number} [start=0] The offset of the reference in the source text, for its range.
 * @returns {IReferenceResult} The reference, or a problem.
 *
 * @public
 */
export function parseReference(text: string, start = 0): IReferenceResult {
  const syntax = syntaxOf(text);
  const range = { start, end: start + text.length };
  if (syntax === 'url') {
    return { reference: { syntax, text, range, url: text, path: [] } };
  }
  const parts =
    syntax === 'tsdoc'
      ? parseTsdoc(text)
      : syntax === 'jsdoc'
        ? parseJsdoc(text)
        : parseJavadoc(text);
  if (typeof parts === 'string') {
    return { problem: parts };
  }
  return { reference: { syntax, text, range, ...parts } };
}

/**
 * @summary Writes a reference in the Javadoc form of tsdocurator.
 *
 * @description
 * The function joins the parts of an {@linkcode IReference}: the module specifier and a
 * colon, the names with dots, then `#`, the member and the parameter list. A name that is
 * not an identifier is quoted. A web address is written as it is. The Javadoc form has no
 * overload number, so `overloadIndex` is not written.
 *
 * `tsdocurator lint` uses this function to suggest the Javadoc form for a TSDoc or JSDoc
 * reference. For a reference in the Javadoc form, the result is the same reference.
 *
 * @example
 * Example 1: Convert a JSDoc namepath
 * ```ts
 * formatReference(parseReference('module:foo/bar~Baz#qux').reference!); // 'foo/bar:Baz#qux'
 * ```
 *
 * @example
 * Example 2: A quoted name
 * ```ts
 * formatReference({ syntax: 'javadoc', text: '', range, path: ['my-name'] }); // '"my-name"'
 * ```
 *
 * @param {IReference} reference The reference to write.
 * @returns {string} The reference in the Javadoc form.
 *
 * @public
 */
export function formatReference(reference: IReference): string {
  if (reference.url !== undefined) {
    return reference.url;
  }
  let text = reference.importPath === undefined ? '' : `${reference.importPath}:`;
  text += reference.path.map((name) => writeName(name, false)).join('.');
  if (reference.member !== undefined) {
    text += `#${writeName(reference.member, true)}`;
    if (reference.parameters !== undefined) {
      text += `(${reference.parameters.join(', ')})`;
    }
  }
  return text;
}

/**
 * @summary The parts of the content of a link tag: the target and the optional label.
 * @description `targetStart` is the offset of the target in the content.
 * @public
 */
export interface ILinkContent {
  /** The reference text, with no white space before or after it. */
  readonly target: string;
  /** The offset of the target in the content. */
  readonly targetStart: number;
  /** The text after the target, when there is one. */
  readonly label?: string;
}

/**
 * @summary Splits the content of a link tag into its target and its label.
 *
 * @description
 * The function accepts the three forms in use. TSDoc puts a pipe between the target and
 * the label: `{@link Foo | the foo}`. JSDoc and Javadoc put white space:
 * `{@link Foo the foo}`. A Javadoc target can have white space inside its parameter list,
 * as in `{@link Foo#bar(int, String) label}`, so the target ends at the first white space
 * outside quotes, brackets and parentheses.
 *
 * @example
 * Example 1: The TSDoc form
 * ```ts
 * splitLinkContent(' Foo | the foo'); // { target: 'Foo', targetStart: 1, label: 'the foo' }
 * ```
 *
 * @example
 * Example 2: A Javadoc parameter list with a space
 * ```ts
 * splitLinkContent('Foo#bar(int, String) the bar').target; // 'Foo#bar(int, String)'
 * ```
 *
 * @param {string} content The text after the tag name.
 * @returns {ILinkContent} The target, its offset, and the label when there is one.
 *
 * @public
 */
export function splitLinkContent(content: string): ILinkContent {
  const targetStart = content.length - content.trimStart().length;
  const body = content.slice(targetStart);
  const pipe = topLevel(body, '|')?.[0];
  if (pipe !== undefined) {
    const target = body.slice(0, pipe).trimEnd();
    const label = body.slice(pipe + 1).trim();
    return label === '' ? { target, targetStart } : { target, targetStart, label };
  }
  let depth = 0;
  let quoted = false;
  let end = 0;
  for (; end < body.length; end += 1) {
    const char = body[end] as string;
    if (quoted) {
      if (char === '\\') {
        end += 1;
      } else if (char === '"') {
        quoted = false;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === '(' || char === '[') {
      depth += 1;
    } else if (char === ')' || char === ']') {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && /\s/.test(char)) {
      break;
    }
  }
  const target = body.slice(0, end);
  const label = body.slice(end).trim();
  return label === '' ? { target, targetStart } : { target, targetStart, label };
}
