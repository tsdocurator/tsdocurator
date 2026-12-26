/**
 * @fileoverview
 * @summary Tests of the generated zone: a build replaces its own files, and never a change of the user (R-38).
 * @author MathAid
 */

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { IGeneratedSite, IVersionRecord } from '@tsdocurator/site';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { checkZone, CODE_FOLDER, DATA_FOLDER, EditedZoneError, writeZone } from '../src/index.ts';

/**
 * @summary The folder of the project.
 * @type {string}
 */
let app: string;

/**
 * @summary Makes the record of a version.
 * @param {string} version The version.
 * @returns {IVersionRecord} The record.
 */
function record(version: string): IVersionRecord {
  return {
    format: 1,
    folder: version,
    version,
    kind: 'release',
    date: '2026-01-01',
    locales: ['en', 'fr'],
    build: version.replace(/\./g, ''),
    pages: { '': ['index'], 'api/a': ['b'] },
    moved: {},
  };
}

/**
 * @summary Makes a small site.
 * @param {string} version The version.
 * @param {Readonly<Record<string, string>>} [more] More files.
 * @returns {IGeneratedSite} The site, with the fields that the zone reads.
 */
function siteOf(version: string, more: Readonly<Record<string, string>> = {}): IGeneratedSite {
  const site: Pick<IGeneratedSite, 'folder' | 'files' | 'copies'> = {
    folder: version,
    files: new Map([
      [`${version}/en/index.html.json`, '{}'],
      ...Object.entries(more),
      [`${version}/data/version.json`, JSON.stringify(record(version))],
    ]),
    copies: new Map(),
  };
  return site as IGeneratedSite;
}

/**
 * @summary Writes the zone of a version.
 * @param {string} version The version.
 * @param {boolean} [isForced] `true` for `--force`.
 * @param {readonly IVersionRecord[]} [versions] The versions that are there.
 * @returns {number} The number of files.
 */
function write(
  version: string,
  isForced = false,
  versions: readonly IVersionRecord[] = [],
): number {
  return writeZone(siteOf(version), { app, copies: new Map(), isForced, versions });
}

/**
 * @summary Returns the path of a file of the generated code.
 * @param {string} name The name.
 * @returns {string} The path.
 */
function code(name: string): string {
  return join(app, CODE_FOLDER, name);
}

beforeEach(() => {
  app = mkdtempSync(join(tmpdir(), 'tsdocurator-zone-'));
});

afterEach(() => {
  rmSync(app, { recursive: true, force: true });
});

describe('writeZone', () => {
  it('writes the client, the routes and the data', async () => {
    write('1.0.0');
    write('1.1.0', false, [record('1.0.0')]);
    const routes = (await import(pathToFileURL(code('routes.js')).href)) as {
      /** The newest version. */
      latest: string;
      /** The versions. */
      versions: ReadonlyArray<{
        /** The folder. */
        folder: string;
        /** The pages. */
        pages: readonly string[];
      }>;
    };
    expect(routes.latest).toBe('1.1.0');
    expect(routes.versions.map(({ folder, pages }) => [folder, [...pages].sort()])).toEqual([
      ['1.1.0', ['api/a/b.html', 'index.html']],
      ['1.0.0', ['api/a/b.html', 'index.html']],
    ]);
    const boot = readFileSync(join(app, DATA_FOLDER, 'boot.js'), 'utf8');
    expect(boot).toContain('"latest":"1.1.0","builds":{"1.1.0":"110","1.0.0":"100"}');
    // The page of the first version is still there.
    expect(existsSync(join(app, DATA_FOLDER, '1.0.0/en/index.html.json'))).toBe(true);
  });

  it('stops for a changed file before it writes, and names every one', () => {
    write('1.0.0');
    appendFileSync(code('client.js'), '// mine\n');
    appendFileSync(code('routes.d.ts'), '// mine\n');
    const error = ((): unknown => {
      try {
        write('1.1.0');
        return undefined;
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toBeInstanceOf(EditedZoneError);
    expect((error as EditedZoneError).files).toEqual([
      `${CODE_FOLDER}/client.js`,
      `${CODE_FOLDER}/routes.d.ts`,
    ]);
    expect(existsSync(join(app, DATA_FOLDER, '1.1.0'))).toBe(false);
    expect(readFileSync(code('client.js'), 'utf8')).toMatch(/\/\/ mine\n$/);
    write('1.1.0', true);
    expect(readFileSync(code('client.js'), 'utf8')).not.toMatch(/mine/);
  });

  it('finds a changed file with no site to write, and does not look for the first one', () => {
    expect(() => checkZone(app)).not.toThrow();
    write('1.0.0');
    expect(() => checkZone(app)).not.toThrow();
    appendFileSync(code('routes.js'), '// mine\n');
    expect(() => checkZone(app)).toThrow(EditedZoneError);
    expect(() => checkZone(app)).toThrow('generated/routes.js');
  });

  it('does not count line breaks of Windows as a change', () => {
    write('1.0.0');
    const text = readFileSync(code('client.js'), 'utf8');
    writeFileSync(code('client.js'), text.replace(/\n/g, '\r\n'));
    expect(() => write('1.1.0')).not.toThrow();
  });

  it('leaves a file as it is when its text is the same, and leaves the files of the user', () => {
    write('1.0.0');
    writeFileSync(code('mine.ts'), 'mine');
    const before = statSync(code('client.js')).mtimeMs;
    write('1.1.0');
    expect(statSync(code('client.js')).mtimeMs).toBe(before);
    expect(readFileSync(code('mine.ts'), 'utf8')).toBe('mine');
  });

  it('stops when a file of the user has the name of a generated file', () => {
    mkdirSync(dirname(code('client.js')), { recursive: true });
    writeFileSync(code('client.js'), 'mine');
    expect(() => write('1.0.0')).toThrow(EditedZoneError);
  });

  it('removes a file that an older version of tsdocurator made', () => {
    write('1.0.0');
    writeFileSync(code('old.js'), 'old');
    const manifest = JSON.parse(readFileSync(code('manifest.json'), 'utf8')) as {
      /** The hashes. */
      files: Record<string, string[]>;
    };
    // The hash of "old".
    manifest.files['old.js'] = ['b0cc21d0ddd2db4a3a2df4f6e6d0ab2b9e5b2d3c2eb5bd0bd59f3a5d6ed5c4ad'];
    writeFileSync(code('manifest.json'), JSON.stringify(manifest));
    // A wrong hash is a change of the user.
    expect(() => write('1.1.0')).toThrow(/old\.js/);
    write('1.1.0', true);
    expect(existsSync(code('old.js'))).toBe(false);
  });

  it('does not take a build that stopped in the middle for a change', () => {
    write('1.0.0');
    const first = readFileSync(code('routes.js'), 'utf8');
    write('1.1.0', false, [record('1.0.0')]);
    const second = readFileSync(code('routes.js'), 'utf8');
    // The state after the manifest with both hashes, and before the file.
    const manifest = JSON.parse(readFileSync(code('manifest.json'), 'utf8')) as {
      /** The hashes. */
      files: Record<string, string[]>;
    };
    write('1.0.0');
    const old = JSON.parse(readFileSync(code('manifest.json'), 'utf8')) as typeof manifest;
    manifest.files['routes.js']?.push(...(old.files['routes.js'] ?? []));
    writeFileSync(code('manifest.json'), JSON.stringify(manifest));
    for (const text of [first, second]) {
      writeFileSync(code('routes.js'), text);
      expect(() => write('1.0.0')).not.toThrow();
      writeFileSync(code('manifest.json'), JSON.stringify(manifest));
    }
  });

  it('does not write into a data folder that tsdocurator did not make', () => {
    mkdirSync(join(app, DATA_FOLDER), { recursive: true });
    writeFileSync(join(app, DATA_FOLDER, 'photo.txt'), 'mine');
    expect(() => write('1.0.0')).toThrow();
    expect(existsSync(code('client.js'))).toBe(false);
  });
});
