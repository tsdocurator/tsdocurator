/**
 * @fileoverview
 * @summary Tests of the reference grammar: the Javadoc form, TSDoc and JSDoc conversion, web addresses.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import { formatReference, parseReference, splitLinkContent } from '../../src/doctree/index.ts';

/**
 * @summary Parses a reference and returns its parts with no text, range or syntax.
 * @param {string} text The reference.
 * @returns {object | undefined} The parts, or `undefined` for a problem.
 */
function parts(text: string): object | undefined {
  const reference = parseReference(text).reference;
  if (reference === undefined) {
    return undefined;
  }
  const { text: _text, range: _range, syntax: _syntax, ...rest } = reference;
  return rest;
}

describe('parseReference: the Javadoc form', () => {
  it.each([
    ['PriorityQueue', { path: ['PriorityQueue'] }],
    ['Outer.Inner', { path: ['Outer', 'Inner'] }],
    ['#peek', { path: [], member: 'peek' }],
    ['PriorityQueue#peek', { path: ['PriorityQueue'], member: 'peek' }],
    [
      '@strata/core/collections:PriorityQueue#enqueue(T)',
      {
        importPath: '@strata/core/collections',
        path: ['PriorityQueue'],
        member: 'enqueue',
        parameters: ['T'],
      },
    ],
    [
      'Foo#bar(int, Map<string, number>)',
      { path: ['Foo'], member: 'bar', parameters: ['int', 'Map<string, number>'] },
    ],
    [
      'Foo#on((event: Event) => void)',
      { path: ['Foo'], member: 'on', parameters: ['(event: Event) => void'] },
    ],
    ['Foo#bar()', { path: ['Foo'], member: 'bar', parameters: [] }],
    ['@scope/pkg:', { importPath: '@scope/pkg', path: [] }],
    ['node:fs:', { importPath: 'node:fs', path: [] }],
    ['node:fs:readFile', { importPath: 'node:fs', path: ['readFile'] }],
    ['./local.ts:helper', { importPath: './local.ts', path: ['helper'] }],
    ['@scope/pkg:default', { importPath: '@scope/pkg', path: ['default'] }],
    ['"my-name"#"odd member"', { path: ['my-name'], member: 'odd member' }],
    ['Iterable#[Symbol.iterator]', { path: ['Iterable'], member: '[Symbol.iterator]' }],
    ['format(string)', { path: ['format'], parameters: ['string'] }],
    [
      '@fx/a:ns.format(number, string)',
      { importPath: '@fx/a', path: ['ns', 'format'], parameters: ['number', 'string'] },
    ],
  ])('reads %s', (text, expected) => {
    expect(parts(text)).toEqual(expected);
    expect(parseReference(text).reference?.syntax).toBe('javadoc');
  });

  it.each(['', 'the queue', 'a:b:c', ':Foo', 'Foo#', 'Foo#bar(', 'Foo..Bar'])(
    'refuses %j with a problem',
    (text) => {
      const result = parseReference(text);
      expect(result.reference).toBeUndefined();
      expect(result.problem).toEqual(expect.any(String));
    },
  );

  it('sets the range from the start offset', () => {
    expect(parseReference('Foo#bar', 10).reference?.range).toEqual({ start: 10, end: 17 });
  });
});

describe('parseReference: other syntaxes', () => {
  it('reads a TSDoc reference with selectors and an overload number', () => {
    const reference = parseReference('@strata/core!PriorityQueue#enqueue:member(1)').reference;
    expect(reference?.syntax).toBe('tsdoc');
    expect(parts('@strata/core!PriorityQueue#enqueue:member(1)')).toEqual({
      importPath: '@strata/core',
      path: ['PriorityQueue'],
      member: 'enqueue',
      overloadIndex: 1,
    });
    expect(parts('!Button.(render:instance)')).toEqual({ path: ['Button', 'render'] });
  });

  it('reads JSDoc namepaths', () => {
    expect(parseReference('module:foo/bar~Baz#qux').reference?.syntax).toBe('jsdoc');
    expect(parts('module:foo/bar~Baz#qux')).toEqual({
      importPath: 'foo/bar',
      path: ['Baz'],
      member: 'qux',
    });
    expect(parts('module:foo/bar')).toEqual({ importPath: 'foo/bar', path: [] });
    expect(parts('Outer~inner')).toEqual({ path: ['Outer', 'inner'] });
  });

  it('reads web addresses', () => {
    const reference = parseReference('https://example.com/a?b=c').reference;
    expect(reference?.syntax).toBe('url');
    expect(reference?.url).toBe('https://example.com/a?b=c');
    expect(parseReference('mailto:docs@example.com').reference?.syntax).toBe('url');
  });
});

describe('formatReference', () => {
  it.each([
    'PriorityQueue',
    '#peek',
    '@strata/core/collections:PriorityQueue#enqueue(T, number)',
    'node:fs:',
    '"my-name"#"odd member"',
    'Iterable#[Symbol.iterator]',
  ])('writes %s back as written', (text) => {
    const reference = parseReference(text).reference;
    expect(reference && formatReference(reference)).toBe(text);
  });

  it('converts TSDoc and JSDoc references to the Javadoc form', () => {
    const tsdoc = parseReference('@strata/core!PriorityQueue#peek').reference;
    const jsdoc = parseReference('module:foo/bar~Baz#qux').reference;
    expect(tsdoc && formatReference(tsdoc)).toBe('@strata/core:PriorityQueue#peek');
    expect(jsdoc && formatReference(jsdoc)).toBe('foo/bar:Baz#qux');
  });
});

describe('splitLinkContent', () => {
  it('splits the TSDoc form at the pipe', () => {
    expect(splitLinkContent(' Foo | the foo')).toEqual({
      target: 'Foo',
      targetStart: 1,
      label: 'the foo',
    });
  });

  it('splits the Javadoc form at the first space outside the parameter list', () => {
    expect(splitLinkContent('Foo#bar(int, String) the bar')).toEqual({
      target: 'Foo#bar(int, String)',
      targetStart: 0,
      label: 'the bar',
    });
  });

  it('has no label when there is no text after the target', () => {
    expect(splitLinkContent('Foo')).toEqual({ target: 'Foo', targetStart: 0 });
  });
});
