/**
 * @fileoverview
 * @summary The error of the messages.
 * @description
 * The error has the key and the locale, so a caller does not need the message.
 * @author MathAid
 */

/**
 * @summary A UI message of a catalog that is not valid ICU MessageFormat.
 * @public
 */
export class MessageError extends Error {
  /** The name of the class: `MessageError`. */
  override readonly name = 'MessageError';

  /** The key of the message. */
  readonly key: string;

  /** The locale of the site. */
  readonly locale: string;

  /**
   * @summary Makes the error.
   * @param {string} key The key of the message.
   * @param {string} locale The locale of the site.
   * @param {Error} cause The error of the parser.
   */
  constructor(key: string, locale: string, cause: Error) {
    super(`The UI message "${key}" of the locale ${locale} is not valid ICU: ${cause.message}`, {
      cause,
    });
    this.key = key;
    this.locale = locale;
  }
}
