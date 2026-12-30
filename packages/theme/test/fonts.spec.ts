/**
 * @fileoverview
 * @summary Tests of the fonts of the default theme, which a site serves itself.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DOCS_TOKENS, GOOGLE_FONTS_HREF, buildTheme } from '../src/index.ts';

describe('The fonts of the theme', () => {
  const theme = buildTheme();
  const css = theme.files.get('assets/css/site.css') ?? '';
  const rules = [...css.matchAll(/@font-face\{([^}]*)\}/g)].map(([, rule = '']) => rule);
  const familyOf = (rule: string): string => /font-family:'([^']+)'/.exec(rule)?.[1] ?? '';

  it('come from the site, and from no other server', () => {
    expect(theme.hasFonts).toBe(true);
    expect(theme.fontsHref).toBeUndefined();
    expect(css).not.toMatch(/url\(["']?(?:https?:)?\/\//);
  });

  it('have a rule for each file, and a file for each rule', () => {
    const named = rules.map((rule) => /url\(([^?)]+)\?v=\d+\.\d+\.\d+\)/.exec(rule)?.[1] ?? '');
    const paths = named.map((address) => posix.join('assets/css', address));
    expect(paths.toSorted()).toEqual([...theme.copies.keys()].toSorted());
    for (const [path, file] of theme.copies) {
      expect(readFileSync(file).subarray(0, 4).toString('latin1'), path).toBe('wOF2');
    }
  });

  it('are the first families of the tokens, with the Latin letters', () => {
    for (const role of ['heading', 'body', 'code']) {
      const [, family = ''] =
        /^'([^']+)'/.exec(DOCS_TOKENS.base[`font.family.${role}`] ?? '') ?? [];
      const latin = rules.filter(
        (rule) =>
          familyOf(rule) === family &&
          rule.includes('font-style:normal') &&
          rule.includes('unicode-range:U+0000-00FF'),
      );
      expect(latin, family).toHaveLength(1);
      expect(latin[0]).toContain('font-display:swap');
    }
    const code = rules.filter((rule) => familyOf(rule) === 'JetBrains Mono');
    expect(code.every((rule) => rule.includes('font-weight:400 700;'))).toBe(true);
  });

  it('go with their licenses', () => {
    const licenses = [...theme.files].filter(([path]) => /^assets\/fonts\/.*\.txt$/.test(path));
    expect(licenses.map(([path]) => path)).toEqual(
      [...new Set(rules.map(familyOf))].map(
        (family) => `assets/fonts/${family.toLowerCase().replaceAll(' ', '-')}-license.txt`,
      ),
    );
    for (const [path, text] of licenses) {
      expect(text, path).toContain('SIL Open Font License, Version 1.1');
    }
  });

  it.each([
    [false, undefined],
    ['fonts/faces.css', 'fonts/faces.css'],
    [GOOGLE_FONTS_HREF, GOOGLE_FONTS_HREF],
  ] as const)('are not in the site when the option is %j', (fonts, href) => {
    const other = buildTheme({ fonts });
    expect(other.fontsHref).toBe(href);
    expect(other.hasFonts).toBe(false);
    expect(other.copies.size).toBe(0);
    expect(other.files.get('assets/css/site.css')).not.toContain('@font-face');
    expect([...other.files.keys()].filter((path) => path.startsWith('assets/fonts/'))).toEqual([]);
  });
});
