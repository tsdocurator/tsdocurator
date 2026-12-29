/**
 * @fileoverview
 * @summary A site with sign-in, for the tests and for `scripts/check-sign-in.ts`.
 * @description
 * {@linkcode addProtectedParts} adds these parts to a copy of the pnpm fixture, and
 * {@linkcode signInConfig} makes the config that protects them:
 *
 * ```text
 *   packages/lib-flat/              a protected package
 *   packages/lib-barrels/src/collections/ring-buffer.ts   a protected file of a public package
 *   docs/internal/PLAN.md           a protected document, with an image and a file of its own
 *   docs/landing.html, landing.fr.html   the landing page
 *   docs/sign-in.js                 the handlers
 * ```
 *
 * {@linkcode identityServer} is the other side of the handlers. It gives a token for a name and a
 * password, and keeps the session in an HttpOnly cookie.
 * @author MathAid
 */

import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { join } from 'node:path';

import type { ITsdocuratorConfig } from '../src/index.ts';

/** The globs of the protected parts. */
export const PROTECT: readonly string[] = [
  'packages/lib-flat/**',
  'packages/lib-barrels/src/collections/ring-buffer.ts',
  'docs/internal/**',
];

/** Text that only the protected parts have. */
export const SECRETS: readonly string[] = [
  'Zanzibar',
  'Directions on a compass',
  'The numbers to add',
  'toDegrees',
  'The plan of the year',
  'secret-map.svg',
];

/** The password of the reader of the tests. The identity server of the tests has no other one. */
export const PASSWORD = 'open-sesame';

/**
 * @summary Adds the protected documents, the landing page and the handlers to a copy of the fixture.
 * @param {string} dir The folder of the copy.
 * @param {string} [identity] The address of the identity server. Default: an address that nobody asks.
 * @returns {void}
 */
export function addProtectedParts(dir: string, identity = 'http://127.0.0.1:9/'): void {
  const write = (path: string, text: string): void => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  write(
    'docs/internal/PLAN.md',
    `# The plan of the year

We go to Zanzibar. See the ![map](secret-map.svg), and the [budget](budget.csv).

## Steps

Use {@link sum} from \`@fx/lib-flat\`.
`,
  );
  write(
    'docs/internal/secret-map.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><title>Zanzibar</title><rect width="20" height="10"/></svg>',
  );
  write('docs/internal/budget.csv', 'place,cost\nZanzibar,100\n');
  write(
    'docs/landing.html',
    `<section class="hero">
<h1>Fast queues</h1>
<p><img src="images/logo.svg" alt="The logo" width="64" height="64"></p>
<p><a class="start" href="GUIDE.md#install">Get started</a> or see {@link PriorityQueue}.</p>
</section>
`,
  );
  write(
    'docs/landing.fr.html',
    '<section class="hero"><h1>Des files rapides</h1><p><a href="GUIDE.md">Commencer</a></p></section>\n',
  );
  write(
    'docs/sign-in.js',
    `const identity = ${JSON.stringify(identity)};

const ask = async (path, body) => {
  const response = await fetch(identity + path, {
    method: 'POST',
    credentials: 'include',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response.ok ? response.json() : null;
};

export const handlers = {
  async login(credentials) {
    const session = await ask('login', credentials);
    if (session === null) {
      throw new Error('The identity server refused the name or the password.');
    }
    return session;
  },
  async refresh() {
    const session = await ask('session');
    if (session === null) {
      throw new Error('There is no session.');
    }
    return session;
  },
  restore: () => ask('session'),
  logout: async () => {
    await ask('logout');
  },
};
`,
  );
}

/**
 * @summary Makes the config of a site with sign-in.
 * @param {string} content The address of the content server.
 * @param {readonly string[]} [protect] The globs. Default: {@linkcode PROTECT}.
 * @returns {ITsdocuratorConfig} The config.
 */
export function signInConfig(
  content: string,
  protect: readonly string[] = PROTECT,
): ITsdocuratorConfig {
  return {
    title: 'Queues',
    version: '1.0.0',
    locales: { targets: ['fr'] },
    landing: 'docs/landing.html',
    signIn: { protect, content, handlers: 'docs/sign-in.js', form: 'password' },
  };
}

/** The picture of each reader. No server has this name, so a check in a browser answers itself. */
export const PICTURE = 'https://pictures.test/reader.svg';

/**
 * @summary An identity server for the tests, with the readers `ada` and `guest`.
 */
export interface IIdentityServer {
  /** Answers `POST /login`, `/session` and `/logout`. */
  readonly handle: RequestListener;
  /** Returns the name of the reader of a token, or `null`. */
  readonly verify: (token: string) => string | null;
  /** Makes every token that the server gave invalid. The sessions stay. */
  readonly expireTokens: () => void;
  /** Ends every session, as after a long time. */
  readonly endSessions: () => void;
}

/**
 * @summary Makes an identity server that keeps its sessions in memory.
 * @param {() => string} origin Returns the origin of the docs site.
 * @returns {IIdentityServer} The server.
 */
export function identityServer(origin: () => string): IIdentityServer {
  const sessions = new Map<string, string>();
  const tokens = new Map<string, string>();
  return {
    verify: (token) => tokens.get(token) ?? null,
    expireTokens: () => tokens.clear(),
    endSessions: () => sessions.clear(),
    handle: (request, response) => {
      let text = '';
      request.on('data', (chunk: Buffer) => {
        text += chunk.toString();
      });
      request.on('end', () => {
        response.setHeader('access-control-allow-origin', origin());
        response.setHeader('access-control-allow-credentials', 'true');
        const cookie = /(?:^|;\s*)sid=([^;]+)/.exec(request.headers.cookie ?? '')?.[1] ?? '';
        const give = (name: string): void => {
          const token = randomUUID();
          tokens.set(token, name);
          response.end(
            JSON.stringify({
              user: { id: name, name, picture: PICTURE, roles: [], permissions: [], level: 0 },
              accessToken: token,
              refreshToken: null,
              accessExpiresAt: null,
            }),
          );
        };
        const known = sessions.get(cookie);
        if (request.url === '/login') {
          const { username, password } = JSON.parse(text) as Record<string, string>;
          if (password === PASSWORD && (username === 'ada' || username === 'guest')) {
            const id = randomUUID();
            sessions.set(id, username);
            response.setHeader('set-cookie', `sid=${id}; HttpOnly; SameSite=Lax; Path=/`);
            give(username);
            return;
          }
        } else if (request.url === '/session' && known !== undefined) {
          give(known);
          return;
        } else if (request.url === '/logout') {
          sessions.delete(cookie);
          response.setHeader('set-cookie', 'sid=; Max-Age=0; Path=/');
          response.end('{}');
          return;
        }
        // A reader with no session is not an error, so the console of the browser stays clean.
        response.writeHead(request.url === '/session' ? 200 : 401).end('null');
      });
    },
  };
}
