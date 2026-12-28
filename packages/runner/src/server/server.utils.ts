/**
 * @fileoverview
 * @summary The helpers of the server.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { LOOPBACK } from './server.const.ts';

/**
 * @summary Returns the name in a `Host` header, with no port.
 * @param {string | undefined} header The header.
 * @returns {string} The name in lower case, or `''` when the header is not valid.
 */
export function hostName(header: string | undefined): string {
  try {
    return new URL(`http://${header ?? ''}`).hostname;
  } catch {
    return '';
  }
}

/**
 * @summary Says if a host name is a name of this computer, as an address has it.
 * @param {string} name The host name, such as `localhost` or `[::1]`.
 * @returns {boolean} `true` for a name in {@linkcode LOOPBACK}.
 */
export function isLoopback(name: string): boolean {
  return LOOPBACK.includes(name);
}
