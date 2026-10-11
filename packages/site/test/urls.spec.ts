/**
 * @fileoverview
 * @summary Tests of the page paths, the anchors, the relative URLs and the HTML escapes.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  anchorFor,
  escapeAttribute,
  escapeHtml,
  escapeUrl,
  fileNameFor,
  moduleFolder,
  relativeUrl,
} from '../src/index.ts';

describe('fileNameFor', () => {
  it('keeps safe names and encodes the other characters', () => {
    expect(fileNameFor('PriorityQueue', new Set())).toBe('PriorityQueue');
    expect(fileNameFor('text.padStart', new Set())).toBe('text.padStart');
    expect(fileNameFor('"#heap"', new Set())).toBe('~22~23heap~22');
    expect(fileNameFor('a/b', new Set())).toBe('a~2fb');
  });

  it('puts a _ before Windows device names and empty names', () => {
    expect(fileNameFor('con', new Set())).toBe('_con');
    expect(fileNameFor('LPT1', new Set())).toBe('_LPT1');
    expect(fileNameFor('aux.d', new Set())).toBe('_aux.d');
    expect(fileNameFor('', new Set())).toBe('_');
  });

  it('gives different files to names that differ only by case', () => {
    const used = new Set<string>(['index']);
    expect(fileNameFor('Foo', used)).toBe('Foo');
    expect(fileNameFor('foo', used)).toBe('foo~2');
    expect(fileNameFor('FOO', used)).toBe('FOO~3');
    expect(fileNameFor('Index', used)).toBe('Index~2');
  });
});

describe('moduleFolder and anchorFor', () => {
  it('keeps the parts of a module id and encodes unsafe characters', () => {
    expect(moduleFolder('@fx/lib/collections')).toBe('@fx/lib/collections');
    expect(moduleFolder('@fx/lib/src/a b.ts')).toBe('@fx/lib/src/a~20b.ts');
    expect(moduleFolder('@fx/lib/src/')).toBe('@fx/lib/src');
    expect(moduleFolder('@fx/con')).toBe('@fx/_con');
  });

  it('makes anchors that keep static members apart and drop quotes', () => {
    expect(anchorFor('#peek')).toBe('peek');
    expect(anchorFor('.create')).toBe('.create');
    expect(anchorFor('#"#heap"')).toBe('#heap');
    expect(anchorFor('#a b')).toBe('a~20b');
  });
});

describe('relativeUrl', () => {
  it('goes up from the folder of the page and down to the target', () => {
    expect(relativeUrl('1.0.0/en/api/@fx/lib/collections/index.html', '1.0.0/en/index.html')).toBe(
      '../../../../index.html',
    );
    expect(relativeUrl('a/x.html', 'a/b/Queue.html#peek')).toBe('b/Queue.html#peek');
    expect(relativeUrl('a/x.html', 'a/y.html')).toBe('y.html');
    expect(relativeUrl('index.html', '1.0.0/en/index.html')).toBe('1.0.0/en/index.html');
    expect(relativeUrl('a/b/c.html', 'assets/css/site.css')).toBe('../../assets/css/site.css');
  });
});

describe('the HTML escapes', () => {
  it('escapes text and attribute values', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
    expect(escapeAttribute('"x"')).not.toContain('"');
  });

  it('removes URLs that run code', () => {
    expect(escapeUrl('javascript:alert(1)')).toBe('#');
    expect(escapeUrl(' JavaScript:alert(1)')).toBe('#');
    expect(escapeUrl('java\tscript:alert(1)')).toBe('#');
    expect(escapeUrl('java\nscript:alert(1)')).toBe('#');
    expect(escapeUrl('vbscript:x')).toBe('#');
    expect(escapeUrl('data:text/html,x')).toBe('#');
    expect(escapeUrl('https://example.com/?a=1&b="2"')).toBe(
      'https://example.com/?a=1&amp;b=&quot;2&quot;',
    );
  });
});
