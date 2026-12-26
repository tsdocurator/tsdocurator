/**
 * @fileoverview
 * @summary Tests of the content server: the reference middleware keeps the rules, and the check finds a server that does not.
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { checkContentServer, protectedContent } from '../src/index.ts';

/** The origin of the docs site. */
const ORIGIN = 'https://docs.example.com';

/** The file that the tests ask for. */
const PAGE = '1.0.0/en/index.html';

/** The servers of the tests, to stop them. */
const servers: Server[] = [];

/** The folder of the tests: the protected folder, and a file beside it. */
let place: string;

/**
 * @summary Starts a server on a free port.
 * @param {RequestListener} handler The handler.
 * @returns {Promise<string>} The address.
 */
async function serve(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

beforeAll(() => {
  place = mkdtempSync(join(tmpdir(), 'tdc-protected-'));
  mkdirSync(join(place, 'site/1.0.0/en'), { recursive: true });
  writeFileSync(join(place, 'site', PAGE), '<!doctype html><title>Secret page</title>');
  writeFileSync(join(place, 'site/1.0.0/en/staff.html'), '<!doctype html><title>Staff</title>');
  writeFileSync(join(place, 'site/.tsdocurator-output'), 'mark');
  writeFileSync(join(place, 'package.json'), '{}');
});

afterAll(() => {
  servers.forEach((server) => server.close());
  rmSync(place, { recursive: true, force: true });
});

/**
 * @summary Makes the reference middleware of the tests.
 * @param {string} [prefix] The start of the paths.
 * @returns {RequestListener} The handler.
 */
function reference(prefix?: string): RequestListener {
  const handle = protectedContent({
    folder: join(place, 'site'),
    origins: [ORIGIN],
    verify: (token) => {
      if (token === 'old') {
        throw new Error('The token is old.');
      }
      return token === 'good' ? { name: 'Ada' } : null;
    },
    allow: (reader, path) => reader.name === 'Grace' || !path.endsWith('staff.html'),
    ...(prefix === undefined ? {} : { prefix }),
  });
  return (request, response) => void handle(request, response);
}

describe('protectedContent', () => {
  it('keeps every rule of the contract', async () => {
    const checks = await checkContentServer({
      url: await serve(reference()),
      path: PAGE,
      token: 'good',
      origin: ORIGIN,
      deniedPath: '1.0.0/en/staff.html',
    });
    expect(checks.filter((check) => !check.ok)).toEqual([]);
    expect(checks).toHaveLength(17);
  });

  it('refuses a token when verify throws, and answers 304 for a version that the reader has', async () => {
    const url = await serve(reference());
    const old = await fetch(url + PAGE, { headers: { authorization: 'Bearer old' } });
    expect([old.status, old.headers.get('www-authenticate')]).toEqual([
      401,
      'Bearer error="invalid_token"',
    ]);
    const headers = { authorization: 'Bearer good' };
    const first = await fetch(url + PAGE, { headers });
    expect(await first.text()).toContain('Secret page');
    const again = await fetch(url + PAGE, {
      headers: { ...headers, 'if-none-match': first.headers.get('etag') ?? '' },
    });
    expect(again.status).toBe(304);
    // A 304 for a reader with no token would tell that the file did not change.
    const stranger = await fetch(url + PAGE, {
      headers: { 'if-none-match': first.headers.get('etag') ?? '' },
    });
    expect(stranger.status).toBe(401);
  });

  it('works under a prefix, and only there', async () => {
    const url = await serve(reference('/protected'));
    const headers = { authorization: 'Bearer good' };
    expect((await fetch(`${url}protected/${PAGE}`, { headers })).status).toBe(200);
    expect((await fetch(url + PAGE, { headers })).status).toBe(404);
    expect((await fetch(`${url}protected2/${PAGE}`, { headers })).status).toBe(404);
  });

  it('does not follow a link out of the folder', async ({ skip }) => {
    try {
      symlinkSync(join(place, 'package.json'), join(place, 'site/1.0.0/link.json'));
    } catch {
      skip('This account cannot make a symbolic link.');
    }
    const url = await serve(reference());
    const answer = await fetch(`${url}1.0.0/link.json`, {
      headers: { authorization: 'Bearer good' },
    });
    expect(answer.status).toBe(404);
  });

  it('refuses an origin with a path, and "*"', () => {
    for (const origin of ['https://docs.example.com/', '*', 'docs.example.com']) {
      expect(() =>
        protectedContent({ folder: place, verify: () => null, origins: [origin] }),
      ).toThrow(/is not an origin/);
    }
  });
});

describe('checkContentServer', () => {
  it('finds a server that gives the files to everybody', async () => {
    const url = await serve((_request, response) => {
      response.setHeader('access-control-allow-origin', '*');
      response.end('<!doctype html><title>Secret page</title>');
    });
    const failed = (
      await checkContentServer({ url, path: PAGE, token: 'good', origin: ORIGIN })
    ).filter((check) => !check.ok);
    expect(failed.map((check) => check.rule)).toEqual(
      expect.arrayContaining([
        'No shared cache can keep the file.',
        'A reader with no token gets 401, and nothing of the file.',
        'A reader with a wrong token gets 401, and nothing of the file.',
        'A reader with no token does not learn which files exist.',
        'Another site cannot send a token.',
      ]),
    );
  });
});
