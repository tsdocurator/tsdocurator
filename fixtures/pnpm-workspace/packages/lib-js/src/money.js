/**
 * An amount of money in minor units, for example cents.
 * @typedef {object} Money
 * @property {number} amount The amount in minor units.
 * @property {string} currency The ISO 4217 code, for example `EUR`.
 */

/**
 * Formats an amount of money for display.
 * @param {Money} money The amount to format.
 * @param {string} [locale='en'] The locale of the result.
 * @returns {string} The formatted amount.
 * @example
 * formatMoney({ amount: 1250, currency: 'EUR' }); // '€12.50'
 */
export function formatMoney(money, locale = 'en') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: money.currency }).format(
    money.amount / 100,
  );
}

/**
 * Reads an amount such as `12.50 EUR`.
 * @param {string} text The text to read.
 * @returns {Money | undefined} The amount, or `undefined` when the text has another form.
 * @see {@link formatMoney}
 */
export function parseMoney(text) {
  const match = /^(\d+)(?:\.(\d{2}))? ([A-Z]{3})$/.exec(text);
  if (match === null) {
    return undefined;
  }
  return {
    amount: Number(match[1]) * 100 + Number(match[2] ?? 0),
    currency: /** @type {string} */ (match[3]),
  };
}
