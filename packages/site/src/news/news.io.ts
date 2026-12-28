/**
 * @fileoverview
 * @summary The I/O of the news.
 * @description
 * Only this file of the module uses the network and the disk.
 * @author MathAid
 */

import { readFile } from 'node:fs/promises';

import type { IFetchedText } from './news.types.ts';

/**
 * @summary Fetches a text.
 * @param {string} url The web address.
 * @param {number} timeout The time limit, in milliseconds.
 * @returns {Promise<IFetchedText>} The answer. An answer that is not a success has no text.
 * @throws {Error} When the server does not answer in the time limit.
 */
export async function fetchText(url: string, timeout: number): Promise<IFetchedText> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  return {
    isGood: response.ok,
    status: response.status,
    text: response.ok ? await response.text() : '',
    type: response.headers.get('content-type') ?? '',
  };
}

/**
 * @summary Reads a text file.
 * @param {string} path The path.
 * @returns {Promise<string>} The text.
 * @throws {Error} When the file cannot be read.
 */
export function readFeed(path: string): Promise<string> {
  return readFile(path, 'utf8');
}
