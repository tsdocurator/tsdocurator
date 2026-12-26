/**
 * @fileoverview
 * @summary Checks that a content server keeps the rules of `openapi.json`, whatever its language.
 * @description
 * A site can use any content server: this package, a worker at the edge, or a server of the
 * owner. {@linkcode checkContentServer} sends real requests to it, and tells which rules it
 * keeps.
 *
 * ```text
 *   checkContentServer --(no token, a wrong token, the token)--> the server
 *                      <-- one IContentCheck for each rule
 * ```
 * @author MathAid
 */

/**
 * @summary The options of {@linkcode checkContentServer}.
 * @public
 */
export interface IContentCheckOptions {
  /** The address of the content server, for example `https://docs-content.example.com/`. */
  readonly url: string;
  /** The path of a file that the server has, for example `1.0.0/en/index.html`. */
  readonly path: string;
  /** A token that can read the file. */
  readonly token: string;
  /** The origin of the docs site. Default: none, and the CORS rules are not checked. */
  readonly origin?: string;
  /** The path of a file that the token must not get, to check the answer 403. Default: none. */
  readonly deniedPath?: string;
}

/**
 * @summary The result of one rule.
 * @public
 */
export interface IContentCheck {
  /** The rule, as a sentence. */
  readonly rule: string;
  /** `true` when the server keeps the rule. */
  readonly ok: boolean;
  /** What the server did. */
  readonly detail: string;
}

/**
 * @summary Sends requests to a content server, and checks the rules of the contract.
 *
 * @description
 * The function does not change anything on the server. It does not follow redirects, so a
 * server that sends a reader to a sign-in page does not keep the rules: the script of the site
 * needs the answer 401.
 *
 * @example
 * Example 1: Check a server before a release
 * ```ts
 * const checks = await checkContentServer({
 *   url: 'https://docs-content.example.com/',
 *   path: '1.0.0/en/index.html',
 *   token: process.env.DOCS_TOKEN,
 *   origin: 'https://docs.example.com',
 * });
 * checks.filter((check) => !check.ok);
 * ```
 *
 * @example
 * Example 2: In a test
 * ```ts
 * expect(checks.filter((check) => !check.ok)).toEqual([]);
 * ```
 *
 * @param {IContentCheckOptions} options The server, a file, and a token that can read it.
 * @returns {Promise<readonly IContentCheck[]>} One result for each rule.
 *
 * @throws {TypeError} When the server cannot be reached.
 *
 * @public
 */
export async function checkContentServer(
  options: IContentCheckOptions,
): Promise<readonly IContentCheck[]> {
  const { path, token, origin, deniedPath } = options;
  const base = options.url.endsWith('/') ? options.url : `${options.url}/`;
  const checks: IContentCheck[] = [];
  const check = (rule: string, ok: boolean, detail: string): void => {
    checks.push({ rule, ok, detail });
  };
  const ask = (
    target: string,
    headers: Record<string, string> = {},
    method = 'GET',
  ): Promise<Response> => fetch(new URL(target, base), { method, headers, redirect: 'manual' });
  const reader = { authorization: `Bearer ${token}` };
  const missing = `${path}.is-not-there`;

  const complete = await ask(path, reader);
  const body = await complete.text();
  check(
    'A reader with a token gets the file.',
    complete.status === 200 && body !== '',
    `${complete.status}`,
  );
  const cache = complete.headers.get('cache-control') ?? '';
  check(
    'No shared cache can keep the file.',
    /\b(?:private|no-store)\b/i.test(cache),
    `Cache-Control: ${cache}`,
  );
  check(
    'The browser cannot guess another type for the file.',
    complete.headers.get('x-content-type-options')?.toLowerCase() === 'nosniff' &&
      complete.headers.has('content-type'),
    `Content-Type: ${complete.headers.get('content-type') ?? 'none'}`,
  );

  for (const [who, headers] of [
    ['A reader with no token', {}],
    ['A reader with a wrong token', { authorization: 'Bearer this-is-not-a-token' }],
  ] as const) {
    const answer = await ask(path, headers);
    const text = await answer.text();
    check(
      `${who} gets 401, and nothing of the file.`,
      answer.status === 401 && (body === '' || !text.includes(body.slice(0, 200))),
      `${answer.status}`,
    );
    check(
      `${who} learns that the server needs a Bearer token.`,
      /^bearer\b/i.test(answer.headers.get('www-authenticate') ?? ''),
      `WWW-Authenticate: ${answer.headers.get('www-authenticate') ?? 'none'}`,
    );
  }
  const hidden = await ask(missing);
  await hidden.body?.cancel();
  check(
    'A reader with no token does not learn which files exist.',
    hidden.status === 401,
    `${hidden.status} for a file that is not there`,
  );
  const absent = await ask(missing, reader);
  await absent.body?.cancel();
  check('A file that is not there gives 404.', absent.status === 404, `${absent.status}`);

  for (const target of ['..%2f..%2fpackage.json', '.tsdocurator-output', '%2e%2e%5cpackage.json']) {
    const answer = await ask(target, reader);
    await answer.body?.cancel();
    check(
      `The path ${target} gives no file.`,
      answer.status >= 400 && answer.status < 500,
      `${answer.status}`,
    );
  }
  const written = await ask(path, reader, 'POST');
  await written.body?.cancel();
  check(
    'The server only gives files: POST does not work.',
    written.status === 405 || written.status === 404,
    `${written.status}`,
  );
  if (deniedPath !== undefined) {
    const denied = await ask(deniedPath, reader);
    await denied.body?.cancel();
    check(
      'A file that the reader cannot have gives 403.',
      denied.status === 403,
      `${denied.status}`,
    );
  }

  if (origin !== undefined) {
    const preflight = (from: string): Promise<Response> =>
      ask(
        path,
        {
          origin: from,
          'access-control-request-method': 'GET',
          'access-control-request-headers': 'authorization',
        },
        'OPTIONS',
      );
    const known = await preflight(origin);
    await known.body?.cancel();
    check(
      'The docs site can send the token.',
      known.ok &&
        known.headers.get('access-control-allow-origin') === origin &&
        /\bauthorization\b/i.test(known.headers.get('access-control-allow-headers') ?? ''),
      `${known.status}, Access-Control-Allow-Origin: ${known.headers.get('access-control-allow-origin') ?? 'none'}`,
    );
    const refused = await ask(path, { origin });
    await refused.body?.cancel();
    check(
      'The docs site can read the answer 401, to renew the token.',
      refused.headers.get('access-control-allow-origin') === origin,
      `Access-Control-Allow-Origin: ${refused.headers.get('access-control-allow-origin') ?? 'none'}`,
    );
    const stranger = await preflight('https://other-site.example');
    await stranger.body?.cancel();
    check(
      'Another site cannot send a token.',
      !['*', 'https://other-site.example'].includes(
        stranger.headers.get('access-control-allow-origin') ?? '',
      ),
      `Access-Control-Allow-Origin: ${stranger.headers.get('access-control-allow-origin') ?? 'none'}`,
    );
  }
  return checks;
}
