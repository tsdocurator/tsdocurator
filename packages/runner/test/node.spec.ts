/**
 * @fileoverview
 * @summary Tests of the search for a Node.js that takes the rights of a program away.
 * @author MathAid
 */

import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { findNode, programNode } from '../src/node/index.ts';

/** A folder for the tests. */
const work = mkdtempSync(join(tmpdir(), 'tsdocurator-node-'));

afterAll(() => rmSync(work, { recursive: true, force: true }));

/**
 * @summary Returns a program that starts, and does not obey `--permission`.
 * @returns {string} The path.
 */
function careless(): string {
  if (process.platform === 'win32') {
    return join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'where.exe');
  }
  const file = join(work, 'careless');
  writeFileSync(file, '#!/bin/sh\nprintf undefined,undefined,undefined\n');
  chmodSync(file, 0o755);
  return file;
}

describe('the Node.js of the programs', () => {
  it('is a Node.js, also when another runtime runs the server', async () => {
    const node = await programNode();
    expect(node).toMatch(/node(?:\.exe)?$/);
    expect(await programNode()).toBe(node);
  });

  it('is never a program that does not obey the option', async () => {
    const node = await programNode();
    expect(await findNode(careless(), dirname(node))).toBe(node);
    await expect(findNode(careless(), '')).rejects.toThrow('needs Node.js 22.13 or later');
  });

  it('never comes from a relative folder of PATH, or from one that is not there', async () => {
    await expect(
      findNode(join(work, 'nothing'), ['.', 'bin', '', join(work, 'missing')].join(delimiter)),
    ).rejects.toThrow('needs Node.js');
  });
});
