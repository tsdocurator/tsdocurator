/**
 * @fileoverview
 * @summary The validators of a session.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import { JSONRPC_VERSION } from '@tsdocurator/runner-protocol';

/**
 * @summary Whether a file name stays in the folder of the run.
 * @param {string} name The name.
 * @returns {boolean} `false` for an absolute path, a drive, a backslash, or a part that is empty, `.` or `..`.
 */
export function isSafeName(name: string): boolean {
  return (
    !/[\\:\0]/.test(name) && name.split('/').every((part) => part !== '' && !/^\.{1,2}$/.test(part))
  );
}

/**
 * @summary Whether a value is a JSON-RPC message with a method, or a response.
 * @param {unknown} value The value.
 * @returns {value is Readonly<Record<string, unknown>>} Whether it is.
 */
export function isMessage(value: unknown): value is Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const message = value as Readonly<Record<string, unknown>>;
  const id = message['id'];
  return (
    message['jsonrpc'] === JSONRPC_VERSION &&
    (id === undefined || typeof id === 'string' || typeof id === 'number') &&
    (typeof message['method'] === 'string' || 'result' in message || 'error' in message)
  );
}
