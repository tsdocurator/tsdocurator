/**
 * @fileoverview
 * @summary Tests of the WebKrnl modules that the site ships: the import map, the closed set of files and the start of the enhanced layer.
 * @description
 * altjsdoc follows the canary build of WebKrnl (A-36), so these tests show at once when an
 * update moves or renames a module that the enhanced layer needs.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { VENDORED_MODULES, VENDOR_FOLDER, vendorFiles } from '../src/vendor.ts';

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

  it('have every module that the enhanced layer imports, and every name', async () => {
    const enhanced = readFileSync(join(SCRIPTS, 'enhanced.js'), 'utf8');
    const imports = [...enhanced.matchAll(/^import \{([^}]+)\} from '(@webkrnl\/[^']+)';/gm)];
    expect(imports.map((match) => match[2]).sort()).toEqual(Object.keys(VENDORED_MODULES).sort());
    for (const [, names = '', specifier = ''] of imports) {
      const path = VENDORED_MODULES[specifier] ?? '';
      const [name = ''] = path.split('/');
      const dist = dirname(fileURLToPath(import.meta.resolve(`@webkrnl/${name}`)));
      const module = (await import(
        pathToFileURL(join(dist, path.slice(name.length + 1))).href
      )) as Record<string, unknown>;
      for (const each of names.split(',').map((text) => text.trim())) {
        expect(module[each], `${specifier}: ${each}`).toBeDefined();
      }
    }
  });

  it('are only the files that the page needs, with a license for each package', () => {
    const files = vendorFiles();
    for (const path of Object.values(VENDORED_MODULES)) {
      expect(files.has(`${VENDOR_FOLDER}/${path}`), path).toBe(true);
      expect(files.has(`${VENDOR_FOLDER}/${path.split('/')[0]}/LICENSE`), path).toBe(true);
    }
    // The other features of the groups stay out.
    expect(
      [...files.keys()].filter((path) => /\/(storage|sync|crypto|testing)\//.test(path)),
    ).toEqual([]);
    const size = [...files.values()].reduce((sum, text) => sum + text.length, 0);
    expect(size).toBeLessThan(450_000);
  });
});
