/**
 * @fileoverview
 * @summary The I/O of the sources of the releases.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { TIMEOUT } from './release-sources.const.ts';

/**
 * @summary Fetches JSON.
 * @param {string} url The address.
 * @param {Readonly<Record<string, string>>} headers The headers.
 * @returns {Promise<{ readonly status: number, readonly value: unknown, readonly headers: Headers }>} The status, the value and the headers.
 */
export async function fetchJson(
  url: string,
  headers: Readonly<Record<string, string>>,
): Promise<{
  /** The status of the answer. */
  readonly status: number;
  /** The value. `undefined` for an answer that is not a success. */
  readonly value: unknown;
  /** The headers of the answer. */
  readonly headers: Headers;
}> {
  const response = await fetch(url, {
    headers: { 'user-agent': 'tsdocurator', ...headers },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) {
    // An unread body keeps the connection open.
    await response.body?.cancel();
    return { status: response.status, value: undefined, headers: response.headers };
  }
  return { status: response.status, value: await response.json(), headers: response.headers };
}
