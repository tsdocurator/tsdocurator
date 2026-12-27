/**
 * @fileoverview
 * @summary Tests of the search engine (`assets/js/search-core.js`): the kinds of match, the ranking and the marked parts.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { packSearchIndex, type ISearchIndex } from '../src/index.ts';

/**
 * @summary One result of a query, as the engine returns it.
 */
interface IResult {
  /** The name. */
  readonly name: string;
  /** The owner of a member, or `''`. */
  readonly owner: string;
  /** The kind. */
  readonly kind: string;
  /** The path of the page, with the anchor of a member. */
  readonly path: string;
  /** The module or package. */
  readonly place: string;
  /** The marked parts of the name, as `[start, end]`. */
  readonly ranges: ReadonlyArray<readonly [number, number]>;
}

/**
 * @summary The engine, as the classic script adds it to the global object.
 */
interface IEngine {
  /** Unpacks an index and prepares it for queries. */
  readonly prepare: (index: ISearchIndex) => ISearchIndex;
  /** Finds the entries of an index that match a query, best first. */
  readonly query: (index: ISearchIndex, text: string, limit?: number) => IResult[];
  /** Returns the positions where the words of a name start. */
  readonly wordStarts: (name: string) => number[];
}

/**
 * @summary The global object of the sandbox that runs the engine.
 */
interface ISandbox {
  /** The engine, which the script adds. */
  TDCSearch?: IEngine;
}

/**
 * @summary The engine, loaded in a sandbox as a page would load it.
 * @type {IEngine}
 */
const engine = ((): IEngine => {
  const sandbox: ISandbox = {};
  runInNewContext(readFileSync(new URL('../assets/js/search-core.js', import.meta.url), 'utf8'), {
    globalThis: sandbox,
  });
  return sandbox.TDCSearch as IEngine;
})();

/**
 * @summary Makes a small index: a package, a module, classes, an interface, a function and members.
 * @returns {ISearchIndex} The index. Each call makes a new one, because the engine prepares an index in place.
 */
function index(): ISearchIndex {
  return {
    prefix: '1.0.0/en',
    kinds: ['package', 'module-ts', 'class', 'interface', 'function', 'method', 'field'],
    pages: [
      'api/@fx/lib/index.html',
      'api/@fx/lib/collections/index.html',
      'api/@fx/lib/PriorityQueue.html',
      'api/@fx/lib/Queue.html',
      'api/@fx/lib/QueueOptions.html',
      'api/@fx/lib/ring_buffer.html',
    ],
    places: ['@fx/lib', '@fx/lib/collections'],
    entries: [
      ['@fx/lib', '', 0, 0, '', 0],
      ['@fx/lib/collections', '', 1, 1, '', 0],
      ['PriorityQueue', '', 2, 2, '', 1],
      ['peek', 'PriorityQueue', 5, 2, 'peek', 1],
      ['Queue', '', 3, 3, '', 1],
      ['QueueOptions', '', 3, 4, '', 1],
      ['ring_buffer', '', 4, 5, '', 1],
      ['size', 'PriorityQueue', 6, 2, 'size', 1],
    ],
  };
}

/**
 * @summary Returns the names of the results of a query, with the owner of a member.
 * @param {string} text The query.
 * @returns {string[]} The names, best first.
 */
function names(text: string): string[] {
  return engine
    .query(index(), text)
    .map((result) => (result.owner === '' ? result.name : `${result.owner}.${result.name}`));
}

describe('the packed index', () => {
  it('gives the same index after the engine unpacks it', () => {
    const full: ISearchIndex = {
      ...index(),
      pages: [...index().pages, 'docs/getting-started.html'],
      entries: [
        ...index().entries,
        ['[Symbol.iterator]', 'Queue', 5, 3, 'symbol-iterator', 1],
        ['Getting started: 1.', 'Guide', 5, 3, 'getting-started-1', 1],
        ['Again', 'Guide', 5, 3, 'again-1', 1],
        ['An example', '', 5, 3, 'example-one', 1],
        ['Getting started', '', 5, 6, '', 0],
      ],
    };
    const packed = packSearchIndex(full);
    expect(packed.entries[3]).toEqual(['peek', 5, 1, 2, 1]);
    expect(packed.entries[9]).toEqual(['Getting started: 1.', 5, 3, 3, 1, 1]);
    expect(packed.pages).toEqual([[0], [1], 0, 0, 0, 0, [2, 'getting-started']]);
    const unpacked = engine.prepare(JSON.parse(JSON.stringify(packed)) as ISearchIndex);
    expect(unpacked.pages).toEqual(full.pages);
    expect(unpacked.entries).toEqual(full.entries);
  });

  it('writes the name of a symbol one time', () => {
    const text = JSON.stringify(packSearchIndex(index()));
    expect(text.split('"ring_buffer"')).toHaveLength(2);
  });
});

describe('the search engine', () => {
  it('splits names into words at case changes and separators', () => {
    expect(engine.wordStarts('PriorityQueue')).toEqual([0, 8]);
    expect(engine.wordStarts('ring_buffer')).toEqual([0, 5]);
    expect(engine.wordStarts('HTTPServer')).toEqual([0]);
    expect(engine.wordStarts('@fx/lib')).toEqual([0, 1, 4]);
  });

  it('ranks the whole name, then the start, then a word start, then initials, then a part', () => {
    expect(names('queue')[0]).toBe('Queue');
    expect(names('queue').slice(0, 3)).toEqual(['Queue', 'QueueOptions', 'PriorityQueue']);
    expect(names('prio')[0]).toBe('PriorityQueue');
    expect(names('buf')).toEqual(['ring_buffer']);
    expect(names('pq')).toEqual(['PriorityQueue']);
    expect(names('ueu').slice(0, 3)).toEqual(['Queue', 'QueueOptions', 'PriorityQueue']);
  });

  it('finds members by name, and by owner and name', () => {
    expect(names('peek')).toEqual(['PriorityQueue.peek']);
    expect(names('priorityqueue.pe')).toEqual(['PriorityQueue.peek']);
    expect(names('queue pe')).toEqual(['PriorityQueue.peek']);
  });

  it('finds symbols by their module, after name matches', () => {
    const results = names('collections');
    expect(results[0]).toBe('@fx/lib/collections');
    expect(results).toContain('Queue');
  });

  it('needs every term to match, ignores case, and returns nothing for an empty query', () => {
    expect(names('QUEUE options')).toEqual(['QueueOptions']);
    expect(names('queue zzz')).toEqual([]);
    expect(names('   ')).toEqual([]);
  });

  it('returns the page path with the prefix and the anchor, and the marked parts of the name', () => {
    const [peek] = engine.query(index(), 'pe');
    expect(peek?.path).toBe('1.0.0/en/api/@fx/lib/PriorityQueue.html#peek');
    expect(peek?.ranges).toEqual([[0, 2]]);
    const [queue] = engine.query(index(), 'pq');
    expect(queue?.ranges).toEqual([
      [0, 1],
      [8, 9],
    ]);
  });

  it('keeps to the limit', () => {
    expect(engine.query(index(), 'e', 2)).toHaveLength(2);
  });
});
