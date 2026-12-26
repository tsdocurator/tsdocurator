/**
 * @fileoverview
 * @summary Tests of the safe output writer and the local static server.
 * @author MathAid
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { OUTPUT_MARKER, serveSite, writeSite } from '../src/index.ts';

/**
 * @summary The temporary folder of one test.
 * @type {string}
 */
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tsdocurator-site-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/**
 * @summary The files of a small site.
 * @type {ReadonlyMap<string, string>}
 */
const FILES: ReadonlyMap<string, string> = new Map([
  ['index.html', '<p>root</p>'],
  ['1.0.0/en/index.html', '<p>overview</p>'],
  ['assets/css/site.css', 'body{}'],
]);

describe('writeSite', () => {
  it('writes the files and the marker to a new folder', () => {
    const out = join(dir, 'out');
    expect(writeSite(FILES, out)).toBe(3);
    expect(readFileSync(join(out, '1.0.0', 'en', 'index.html'), 'utf8')).toBe('<p>overview</p>');
    expect(existsSync(join(out, OUTPUT_MARKER))).toBe(true);
  });

  it('refuses a folder with files and no marker, and writes nothing', () => {
    writeFileSync(join(dir, 'notes.txt'), 'mine');
    expect(() => writeSite(FILES, dir)).toThrow(/did not make/);
    expect(existsSync(join(dir, 'index.html'))).toBe(false);
  });

  it('replaces the old version folder and keeps the other versions', () => {
    const out = join(dir, 'out');
    writeSite(
      new Map([
        ['1.0.0/en/old.html', 'old'],
        ['0.9.0/en/index.html', 'keep'],
      ]),
      out,
    );
    writeSite(FILES, out, { replace: ['1.0.0'] });
    expect(existsSync(join(out, '1.0.0', 'en', 'old.html'))).toBe(false);
    expect(existsSync(join(out, '0.9.0', 'en', 'index.html'))).toBe(true);
  });

  it('does not write a file again when its text is the same, and removes empty folders', () => {
    const out = join(dir, 'same');
    writeSite(
      new Map([
        ['1.0.0/a.html', 'a'],
        ['1.0.0/b.html', 'b'],
        ['1.0.0/old/c.html', 'c'],
      ]),
      out,
    );
    const past = new Date('2020-01-01T00:00:00Z');
    for (const name of ['a.html', 'b.html']) {
      utimesSync(join(out, '1.0.0', name), past, past);
    }
    writeSite(
      new Map([
        ['1.0.0/a.html', 'a'],
        ['1.0.0/b.html', 'new'],
      ]),
      out,
      { replace: ['1.0.0'] },
    );
    expect(statSync(join(out, '1.0.0/a.html')).mtime).toEqual(past);
    expect(statSync(join(out, '1.0.0/b.html')).mtime).not.toEqual(past);
    expect(readFileSync(join(out, '1.0.0/b.html'), 'utf8')).toBe('new');
    expect(readdirSync(join(out, '1.0.0')).sort()).toEqual(['a.html', 'b.html']);
  });

  it('refuses paths outside the folder', () => {
    expect(() => writeSite(new Map([['../escape.html', 'x']]), join(dir, 'out'))).toThrow(
      /outside/,
    );
    expect(() => writeSite(FILES, join(dir, 'out'), { replace: ['..'] })).toThrow(/outside/);
    expect(existsSync(join(dir, 'escape.html'))).toBe(false);
  });
});

describe('serveSite', () => {
  it('serves files and folder indexes on 127.0.0.1, and nothing outside the folder', async () => {
    const out = join(dir, 'out');
    writeSite(FILES, out);
    mkdirSync(join(dir, 'secret'));
    writeFileSync(join(dir, 'secret.txt'), 'secret');
    const server = await serveSite(out, { port: 0 });
    try {
      expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      const page = await fetch(`${server.url}1.0.0/en/`);
      expect(page.status).toBe(200);
      expect(page.headers.get('content-type')).toContain('text/html');
      expect(await page.text()).toBe('<p>overview</p>');
      const css = await fetch(`${server.url}assets/css/site.css`);
      expect(css.headers.get('content-type')).toContain('text/css');
      expect((await fetch(`${server.url}missing.html`)).status).toBe(404);
      expect((await fetch(`${server.url}..%2Fsecret.txt`)).status).toBe(404);
      expect((await fetch(`${server.url}%2e%2e/secret.txt`)).status).toBe(404);
      expect((await fetch(server.url, { method: 'POST' })).status).toBe(405);
    } finally {
      await server.close();
    }
  });
});
