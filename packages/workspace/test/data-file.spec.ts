/**
 * @fileoverview
 * @summary Tests of the code files that a package has only as data.
 * @author MathAid
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DATA_ENDING, dataFileName, dataFilePath } from '../src/index.ts';

describe('dataFileName', () => {
  it.each(['a.js', 'a.mjs', 'a.ts', 'a.tsx', 'a.d.ts', 'src/[...path].ts'])(
    'takes the second ending from %s',
    (name) => {
      expect(dataFileName(`${name}${DATA_ENDING}`)).toBe(name);
      expect(dataFileName(name)).toBe(name);
    },
  );

  it.each(['robots.txt', 'notes.json.txt', 'js.txt', '.js.txt'])('leaves %s as it is', (name) => {
    expect(dataFileName(name)).toBe(name);
  });
});

describe('dataFilePath', () => {
  let dir = '';

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tsdocurator-data-file-'));
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('finds both forms, and takes the file with its own name first', () => {
    const file = join(dir, 'a.js');
    writeFileSync(`${file}${DATA_ENDING}`, '');
    expect(dataFilePath(file)).toBe(`${file}${DATA_ENDING}`);
    writeFileSync(file, '');
    expect(dataFilePath(file)).toBe(file);
  });

  it('returns the path as it is when nothing is there', () => {
    expect(dataFilePath(join(dir, 'b.js'))).toBe(join(dir, 'b.js'));
  });
});
