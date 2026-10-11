/**
 * @fileoverview
 * @summary The adapter of `@webkrnl/design-system`: the token types and the three functions that the theme uses.
 * @description
 * The type declarations of `@webkrnl/design-system` 0.1.0-rc.2 re-export with paths that
 * have no extension, so TypeScript with `nodenext` sees no exports (B-001). The JavaScript
 * is correct. This file imports the module as a namespace and gives it the types of the
 * WebKrnl source, so the rest of the package has normal types.
 *
 * ```text
 *   tokens.ts, build.ts --> webkrnl.ts --> @webkrnl/design-system (runtime)
 * ```
 *
 * Remove the cast when WebKrnl fixes its declarations. The types here are copies of the
 * WebKrnl types at 0.1.0-rc.2, the exact version of the catalog (A-36).
 *
 * @example
 * Write the CSS of a token set
 * ```ts
 * renderThemeCss({ base: { 'color.text': '#000' } });
 * ```
 * @see docs/BUGS.md B-001
 * @author MathAid
 */

import * as designSystem from '@webkrnl/design-system';

/**
 * @summary The values of the token modes over the base: dark, high contrast and density.
 * @public
 */
export interface ITokenModes {
  /** The values of the dark color scheme. */
  readonly dark?: Readonly<Record<string, string>>;
  /** The values of high contrast in the light color scheme. */
  readonly contrast?: Readonly<Record<string, string>>;
  /** The values of high contrast in the dark color scheme. */
  readonly darkContrast?: Readonly<Record<string, string>>;
  /** The values of the compact and the spacious density. */
  readonly density?: Readonly<
    Partial<Record<'compact' | 'spacious', Readonly<Record<string, string>>>>
  >;
}

/**
 * @summary A WebKrnl token set: the base values, and the values of each mode.
 * @public
 */
export interface ITokenSet {
  /** The base values, by token name such as `color.text`. */
  readonly base: Readonly<Record<string, string>>;
  /** The values of the modes. A mode value needs a base value of the same name. */
  readonly modes?: ITokenModes;
}

/**
 * @summary The functions of `@webkrnl/design-system` that the theme uses.
 */
interface IDesignSystemApi {
  /** Throws a `RangeError` when a token name breaks the naming rule, or a mode value has no base value. */
  readonly checkTokens: (tokens: ITokenSet) => void;
  /** Writes the CSS of a token set, with the rules of the modes and the system preferences. */
  readonly renderThemeCss: (tokens: ITokenSet) => string;
  /** Writes the `<script>` element that applies the saved theme before the first paint. */
  readonly renderThemeScript: (
    tokens?: ITokenSet,
    options?: { /** The CSP nonce of the script. */ readonly nonce?: string },
  ) => string;
}

/**
 * @summary The functions of the module, with their types (B-001).
 * @type {IDesignSystemApi}
 */
const api = designSystem as unknown as IDesignSystemApi;

/**
 * @summary Checks a token set with the WebKrnl rules.
 * @param {ITokenSet} tokens The token set.
 * @returns {void}
 * @throws {RangeError} When a name breaks the naming rule, or a mode value has no base value.
 * @public
 */
export function checkTokens(tokens: ITokenSet): void {
  api.checkTokens(tokens);
}

/**
 * @summary Writes the CSS of a token set with the WebKrnl rules for modes and system preferences.
 * @param {ITokenSet} tokens The token set.
 * @returns {string} The CSS.
 * @public
 */
export function renderThemeCss(tokens: ITokenSet): string {
  return api.renderThemeCss(tokens);
}

/**
 * @summary Writes the WebKrnl script that applies the saved theme before the first paint.
 * @param {ITokenSet} tokens The token set, to scale the font sizes.
 * @returns {string} The script, with no `<script>` element around it.
 * @public
 */
export function renderThemeScriptBody(tokens: ITokenSet): string {
  return api
    .renderThemeScript(tokens)
    .replace(/^<script[^>]*>/, '')
    .replace(/<\/script>$/, '');
}
