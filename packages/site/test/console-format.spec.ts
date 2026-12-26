/**
 * @fileoverview
 * @summary Tests of the log formatter of the playground: it writes values as Node.js does.
 * @description
 * An example has one expected output for the server and for the page, so most cases compare the
 * script with `util.format` of Node.js. The last ones are the differences that its file names.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { format } from 'node:util';
import { runInThisContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

/**
 * @summary What the script adds to the global object.
 */
interface IFormatterData {
  /** The data of altjsdoc. */
  readonly __AJD__: {
    /** Writes the arguments of a `console` method. */
    readonly formatLog: (args: readonly unknown[]) => string;
  };
}

// The script is a classic script of the browser, so the test runs it as one.
runInThisContext(readFileSync(new URL('../assets/js/console-format.js', import.meta.url), 'utf8'));

/** The formatter of the script. */
const formatLog = (globalThis as unknown as IFormatterData).__AJD__.formatLog;

/** A class with a field. */
class Point {
  /** The position. */
  readonly x = 1;
}

/** A class with a parent. */
class Point3 extends Point {}

/** An object that has itself. */
const circle: Record<string, unknown> = { name: 'a' };
circle['self'] = [circle];

describe('formatLog', () => {
  it.each<readonly [string, readonly unknown[]]>([
    ['nothing', []],
    ['strings', ['a', 'b c', '']],
    ['primitives', [1, -0, 2n, true, null, undefined, Symbol('s'), NaN]],
    ['an object', [{ a: 1, 'b-c': 'x', c: null }]],
    ['quotes', [["it's", 'say "hi"', `it's "both"`, 'line\nend']]],
    ['empty values', [{}, [], new Map(), new Set()]],
    [
      'lists',
      [
        [1, 2, 3],
        ['a', ['b', ['c', ['d']]]],
      ],
    ],
    ['a map and a set', [new Map<unknown, unknown>([['a', { b: 1 }]]), new Set([1, 'x'])]],
    ['a typed array', [new Uint8Array([1, 2, 3])]],
    ['instances', [new Point(), new Point3()]],
    ['classes and functions', [Point, Point3, format, () => 1, async function wait() {}]],
    ['no prototype', [Object.create(null)]],
    ['deep objects', [{ a: { b: { c: { d: 1 } } }, l: [[[[1]]]] }]],
    ['accessors', [Object.defineProperty({}, 'a', { get: () => 1, enumerable: true })]],
    ['a date and a pattern', [new Date(0), /a+/gi, [new Date(0)]]],
    ['long objects', [{ first: 'x'.repeat(40), second: { third: 'y'.repeat(40) } }]],
    ['many items', [Array.from({ length: 103 }, () => 'a long text that needs a line')]],
    ['marks', ['%s is %d, %i, %f, %j and %% %s', 'a', '5', 5.9, '1.5', { a: 1 }]],
    ['objects in marks', ['%O %o', { a: 1 }, 'rest']],
    ['no value for a mark', ['%s']],
    ['values after the marks', ['%s', 'a', 'b', { c: 1 }]],
  ])('writes %s as Node.js does', (_name, args) => {
    // `%o` of Node.js also shows hidden properties, so only a string has the same text.
    expect(formatLog(args)).toBe(format(...args));
  });

  it('writes an error with no stack, and with its cause', () => {
    const error = new TypeError('Wrong.', { cause: new Error('Deep.') });
    expect(formatLog([error])).toBe('TypeError: Wrong. [cause: [Error: Deep.]]');
    expect(formatLog([{ error: new Error('No.') }])).toBe('{ error: [Error: No.] }');
  });

  it('writes a symbol key as Node.js 24 does', () => {
    // Older versions of Node.js put it in brackets.
    expect(formatLog([{ [Symbol('k')]: 1 }])).toBe('{ Symbol(k): 1 }');
  });

  it('stops at a circle', () => {
    expect(formatLog([circle])).toBe("{ name: 'a', self: [ [Circular] ] }");
  });
});
