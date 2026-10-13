/**
 * @fileoverview
 * @summary The adapter of `@webkrnl/translation`: the ICU engine and the locale functions that the site uses.
 * @description
 * The type declarations of `@webkrnl/translation` 0.1.0-rc.2 re-export with paths that
 * have no extension, so TypeScript with `nodenext` sees no exports (B-001). The JavaScript
 * is correct. This file imports the module as a namespace and gives it the types of the
 * WebKrnl source, as `packages/theme/src/webkrnl.ts` does for the design system.
 *
 * ```text
 *   i18n.ts --> webkrnl-i18n.ts --> @webkrnl/translation (parseMessage, formatMessage, ...)
 * ```
 *
 * @example
 * Format a plural
 * ```ts
 * formatMessage(parseMessage('{count, plural, one {# result} other {# results}}'), { count: 2 }, createFormatContext('en'));
 * ```
 * @see docs/BUGS.md B-001
 * @author MathAid
 */

import * as translation from '@webkrnl/translation';

/**
 * @summary A compiled ICU message: text, and nodes for arguments, numbers, dates, plurals and selects. It is plain JSON.
 * @public
 */
export type CompiledMessage = readonly unknown[];

/**
 * @summary The formatting context of a locale: its number, date and plural rules.
 * @public
 */
export interface IFormatContext {
  /** The locale of the context. */
  readonly locale: string;
}

/**
 * @summary The functions of `@webkrnl/translation` that the site uses.
 */
interface ITranslationApi {
  /** Compiles an ICU message, or throws a `MessageSyntaxError`. */
  readonly parseMessage: (source: string) => CompiledMessage;
  /** Formats a compiled message with its parameters. */
  readonly formatMessage: (
    message: CompiledMessage,
    params: Readonly<Record<string, unknown>>,
    context: IFormatContext,
  ) => string;
  /** Makes the formatting context of a locale. */
  readonly createFormatContext: (
    locale: string,
    options?: {
      /** `true` to escape the values of the arguments for HTML. */
      readonly escape?: boolean;
    },
  ) => IFormatContext;
  /** Returns the canonical form of a locale tag, or `null` for a tag that is not valid. */
  readonly canonicalLocale: (tag: string | null | undefined) => string | null;
  /** Returns the direction of the text of a locale. */
  readonly textDirection: (locale: string) => 'ltr' | 'rtl';
}

/**
 * @summary The functions of the module, with their types (B-001).
 * @type {ITranslationApi}
 */
const api = translation as unknown as ITranslationApi;

/**
 * @summary Compiles an ICU message.
 * @param {string} source The ICU message.
 * @returns {CompiledMessage} The compiled message.
 * @throws {Error} When the message is not valid ICU.
 * @public
 */
export function parseMessage(source: string): CompiledMessage {
  return api.parseMessage(source);
}

/**
 * @summary Formats a compiled message as plain text.
 * @param {CompiledMessage} message The compiled message.
 * @param {Readonly<Record<string, unknown>>} params The parameters.
 * @param {IFormatContext} context The formatting context of the locale.
 * @returns {string} The text.
 * @public
 */
export function formatMessage(
  message: CompiledMessage,
  params: Readonly<Record<string, unknown>>,
  context: IFormatContext,
): string {
  return api.formatMessage(message, params, context);
}

/**
 * @summary Makes the formatting context of a locale, with no escaping.
 * @param {string} locale The locale.
 * @returns {IFormatContext} The context.
 * @public
 */
export function createFormatContext(locale: string): IFormatContext {
  return api.createFormatContext(locale, { escape: false });
}

/**
 * @summary Returns the canonical form of a locale tag, such as `fr-CA` for `fr_ca`.
 * @param {string} tag The tag.
 * @returns {string | null} The canonical tag, or `null` when the tag is not valid.
 * @public
 */
export function canonicalLocale(tag: string): string | null {
  return api.canonicalLocale(tag);
}

/**
 * @summary Returns the direction of the text of a locale: `rtl` for Arabic, Hebrew, Persian, Urdu and others.
 * @param {string} locale The locale.
 * @returns {'ltr' | 'rtl'} The direction.
 * @public
 */
export function textDirection(locale: string): 'ltr' | 'rtl' {
  return api.textDirection(locale);
}
