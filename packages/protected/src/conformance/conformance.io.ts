/**
 * @fileoverview
 * @summary The I/O of the check of a content server: the requests to the server.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary Sends one request to the content server, and does not follow a redirect.
 * @param {URL} url The address of the file.
 * @param {Readonly<Record<string, string>>} headers The headers of the request.
 * @param {string} method The method, such as `GET`.
 * @returns {Promise<Response>} The answer. A redirect is an answer too, so a check can see it.
 */
export function askServer(
  url: URL,
  headers: Readonly<Record<string, string>>,
  method: string,
): Promise<Response> {
  return fetch(url, { method, headers, redirect: 'manual' });
}
