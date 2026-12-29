/**
 * @fileoverview
 * @summary Tests of the WebKrnl modules that the site ships: the import map, the closed set of files and the start of the enhanced layer.
 * @description
 * tsdocurator follows the canary build of WebKrnl (A-36), and an update can move or rename a
 * module. These tests then show which module of the enhanced layer is missing.
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  PLAYGROUND_MODULES,
  SIGN_IN_MODULE,
  VENDORED_MODULES,
  VENDOR_FOLDER,
  MODULE_SCRIPTS,
  distOf,
  vendorFiles,
} from '../src/vendor/index.ts';

/**
 * @summary The folder of the scripts of the site.
 * @type {string}
 */
const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'js');

describe('the vendored WebKrnl modules', () => {
  it('have the same import map in the base script', () => {
    const base = readFileSync(join(SCRIPTS, 'base.js'), 'utf8');
    const map = Object.fromEntries(
      [...base.matchAll(/'(@webkrnl\/[^']+)': vendor \+ '([^']+)'/g)].map((match) => [
        match[1],
        match[2],
      ]),
    );
    expect(map).toEqual(VENDORED_MODULES);
  });

  it('have the same list of module scripts in the base script, and each script is there', () => {
    const base = readFileSync(join(SCRIPTS, 'base.js'), 'utf8');
    const list = /\[((?:'[\w-]+\.js',?\s*)+)\]\.forEach\(/.exec(base)?.[1] ?? '';
    expect([...list.matchAll(/'([^']+)'/g)].map((match) => match[1])).toEqual(MODULE_SCRIPTS);
    // The build makes sign-in-handlers.js from the file of the config.
    for (const name of MODULE_SCRIPTS.filter((each) => each !== 'sign-in-handlers.js')) {
      expect(existsSync(join(SCRIPTS, name)), name).toBe(true);
    }
  });

  it('have every module that the enhanced layer imports, and every name', async () => {
    const enhanced = readFileSync(join(SCRIPTS, 'enhanced.js'), 'utf8');
    const playground = readFileSync(join(SCRIPTS, 'playground.js'), 'utf8');
    const signIn = readFileSync(join(SCRIPTS, 'sign-in.js'), 'utf8');
    const imports: Array<readonly [string, string]> = [
      ...enhanced.matchAll(/^import \{([^}]+)\} from '(@webkrnl\/[^']+)';/gm),
    ].map(([, names = '', specifier = '']) => [names, specifier]);
    expect(imports.map(([, specifier]) => specifier).sort()).toEqual(
      Object.keys(VENDORED_MODULES)
        .filter(
          (specifier) => !PLAYGROUND_MODULES.includes(specifier) && specifier !== SIGN_IN_MODULE,
        )
        .sort(),
    );
    // The playground imports its modules at the first run: `const [{ A }, { B }] = ... import('b')`.
    const lazy = [...playground.matchAll(/import\('(@webkrnl\/[^']+)'\)/g)].map(
      (match) => match[1],
    );
    expect(lazy.sort()).toEqual(['@webkrnl/core', ...PLAYGROUND_MODULES].sort());
    const signInImports = [
      ...signIn.matchAll(/import\('(@webkrnl\/[^']+)'\)|from '(@webkrnl\/[^']+)'/g),
    ].map((match) => match[1] ?? match[2]);
    expect(signInImports.sort()).toEqual(['@webkrnl/core', SIGN_IN_MODULE]);
    imports.push(
      ['Kernel', '@webkrnl/core'],
      ['createAuth, AUTH_ID', SIGN_IN_MODULE],
      ['createRealtime, REALTIME_ID', '@webkrnl/transport/realtime'],
    );
    for (const [names, specifier] of imports) {
      const path = VENDORED_MODULES[specifier] ?? '';
      const [name = ''] = path.split('/');
      const dist = distOf(name);
      const module = (await import(
        pathToFileURL(join(dist, path.slice(name.length + 1))).href
      )) as Record<string, unknown>;
      for (const each of names.split(',').map((text) => text.trim())) {
        expect(module[each], `${specifier}: ${each}`).toBeDefined();
      }
    }
  });

  it('are only the files that the page needs, with a license for each package', () => {
    const files = vendorFiles({ playground: true, signIn: true });
    for (const path of Object.values(VENDORED_MODULES)) {
      expect(files.has(`${VENDOR_FOLDER}/${path}`), path).toBe(true);
      expect(files.has(`${VENDOR_FOLDER}/${path.split('/')[0]}/LICENSE`), path).toBe(true);
    }
    // The other features of the groups stay out.
    expect(
      [...files.keys()].filter((path) => /\/(storage|sync|crypto|testing)\//.test(path)),
    ).toEqual([]);
    const size = [...files.values()].reduce((sum, text) => sum + text.length, 0);
    expect(size).toBeLessThan(500_000);
  });

  it('have the transport only for a site with a runner server, and the auth only with sign-in', () => {
    const paths = [...vendorFiles().keys()];
    expect(paths.some((path) => path.includes('/core/'))).toBe(true);
    expect(paths.filter((path) => /webkrnl\/(?:transport|security\/auth)\//.test(path))).toEqual(
      [],
    );
  });
});
