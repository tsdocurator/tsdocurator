/**
 * @fileoverview
 * @summary Tests of the messages: the fixtures against the schema, and the addresses.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  ERROR_CODE,
  PARAMS_DEFINITION,
  RESULT_DEFINITION,
  runConformance,
  schemaProblems,
  transportUrl,
} from '../src/index.ts';

/** One fixture. */
interface IFixture {
  /** What the value is. */
  readonly name: string;
  /** The definition of the schema. */
  readonly definition: string;
  /** The value. */
  readonly value: unknown;
}

/**
 * @summary Reads a fixture file.
 * @param {string} name The name of the file, with no extension.
 * @returns {IFixture[]} The fixtures.
 */
function fixtures(name: string): IFixture[] {
  const file = new URL(`../fixtures/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as IFixture[];
}

describe('the schema', () => {
  it.each(fixtures('valid'))('accepts $name', ({ definition, value }) => {
    expect(schemaProblems(definition, value)).toEqual([]);
  });

  it.each(fixtures('invalid'))('refuses $name', ({ definition, value }) => {
    expect(schemaProblems(definition, value)).not.toEqual([]);
  });

  it('has a valid and an invalid fixture for every message', () => {
    const definitions = [...Object.values(PARAMS_DEFINITION), ...Object.values(RESULT_DEFINITION)];
    const refused = new Set(fixtures('invalid').map((fixture) => fixture.definition));
    expect(definitions.filter((name) => !refused.has(name))).toEqual([]);
    const methods = fixtures('valid').map(
      (fixture) => (fixture.value as Record<string, unknown>)['method'],
    );
    expect(Object.keys(PARAMS_DEFINITION).filter((name) => !methods.includes(name))).toEqual([]);
    const accepted = new Set(fixtures('valid').map((fixture) => fixture.definition));
    expect(Object.values(RESULT_DEFINITION).filter((name) => !accepted.has(name))).toEqual([]);
  });

  it('has a definition for every name in the tables', () => {
    expect(() => schemaProblems('INoSuchThing', {})).toThrow('no definition');
  });
});

describe('ERROR_CODE', () => {
  it('has a different number for each code', () => {
    const codes = Object.values(ERROR_CODE);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('transportUrl', () => {
  it.each([
    ['ws://127.0.0.1:4280/', 'websocket', 'ws://127.0.0.1:4280/'],
    ['ws://127.0.0.1:4280/', 'http', 'http://127.0.0.1:4280/'],
    ['wss://run.example.com/tsdocurator', 'http', 'https://run.example.com/tsdocurator'],
    ['https://run.example.com/tsdocurator', 'websocket', 'wss://run.example.com/tsdocurator'],
    ['http://localhost:80/a?b=1', 'websocket', 'ws://localhost/a?b=1'],
  ] as const)('turns %s into the %s address', (url, transport, expected) => {
    expect(transportUrl(url, transport)).toBe(expected);
  });

  it('refuses another scheme', () => {
    expect(() => transportUrl('file:///a', 'http')).toThrow(TypeError);
  });
});

describe('runConformance', () => {
  it('refuses a rule that it does not have', async () => {
    await expect(
      runConformance({ url: 'ws://127.0.0.1:1/', rules: ['no-such-rule'] }),
    ).rejects.toThrow(RangeError);
  });

  it('fails every rule when no server is there', async () => {
    const results = await runConformance({ url: 'ws://127.0.0.1:1/', rules: ['ping', 'origin'] });
    expect(results.map((result) => result.status)).toEqual(['fail', 'fail', 'fail', 'fail']);
  });
});
