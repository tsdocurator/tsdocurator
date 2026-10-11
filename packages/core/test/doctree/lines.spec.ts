/**
 * @fileoverview
 * @summary Tests of `stripComment`: delimiters, line prefixes, indentation and the offset map.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import { stripComment } from '../../src/doctree/index.ts';

describe('stripComment', () => {
  it('removes the delimiters of a one-line comment', () => {
    expect(stripComment('/** A note. */')?.text).toBe('A note.');
  });

  it('removes the prefix and one space, and keeps more indentation', () => {
    const text = stripComment('/**\n * One.\n *   Two.\n *\n */')?.text;
    expect(text).toBe('\nOne.\n  Two.\n\n');
  });

  it('accepts a prefix with no space and CRLF line endings', () => {
    expect(stripComment('/**\r\n *One.\r\n */')?.text).toBe('\nOne.\n');
  });

  it('removes the indentation that lines with no prefix share', () => {
    const text = stripComment('/**\n    One.\n      Two.\n */')?.text;
    expect(text).toBe('\nOne.\n  Two.\n');
  });

  it('refuses text that is not a doc comment', () => {
    expect(stripComment('/* plain */')).toBeUndefined();
    expect(stripComment('/**/')).toBeUndefined();
    expect(stripComment('// line')).toBeUndefined();
  });

  it('maps offsets of the text back to the source', () => {
    const source = 'const a = 1;\n/**\n * The b.\n *   Indented.\n */\nconst b = 2;';
    const start = source.indexOf('/**');
    const end = source.indexOf('*/') + 2;
    const stripped = stripComment(source, start, end);
    expect(stripped).toBeDefined();
    const text = stripped?.text ?? '';
    for (const word of ['The b.', 'Indented.']) {
      const offset = text.indexOf(word);
      const sourceOffset = stripped?.toSource(offset) ?? -1;
      expect(source.slice(sourceOffset, sourceOffset + word.length)).toBe(word);
    }
  });
});
