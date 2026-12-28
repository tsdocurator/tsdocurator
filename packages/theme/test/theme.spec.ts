/**
 * @fileoverview
 * @summary Tests of the default theme: the tokens and their contrast, the CSS, the theme script and the icons.
 * @author MathAid
 */

import { runInNewContext } from 'node:vm';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { contrastRatio } from '@webkrnl/branding';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DEFAULT_ACCENTS,
  DEFAULT_ICONS,
  appearanceCss,
  DOCS_TOKENS,
  GOOGLE_FONTS_HREF,
  buildIcons,
  buildTheme,
  type IIconEntry,
} from '../src/index.ts';
import { checkTokens } from '../src/webkrnl.ts';

/**
 * @summary Returns a color as a hex color: a translucent `rgba()` color is mixed over a background.
 * @param {string} color A hex color, or an `rgba()` color.
 * @param {string} background The hex color behind it.
 * @param {number} [opacity] An extra opacity, such as the text opacity of prose. Default: `1`.
 * @returns {string} The hex color that the eye sees.
 */
function seen(color: string, background: string, opacity = 1): string {
  const channels = (hex: string): number[] =>
    (hex.slice(1).match(/../g) ?? []).map((pair) => parseInt(pair, 16));
  const rgba = /rgba?\(([^)]+)\)/.exec(color);
  const parts =
    rgba === null ? [...channels(color), 1] : (rgba[1] as string).split(',').map(Number);
  const alpha = (parts[3] ?? 1) * opacity;
  const back = channels(background);
  return `#${[0, 1, 2]
    .map((index) =>
      Math.round((parts[index] as number) * alpha + (back[index] as number) * (1 - alpha))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/**
 * @summary The values of the four themes, with the modes put over the base as WebKrnl does.
 * @type {ReadonlyArray<[string, Readonly<Record<string, string>>]>}
 */
const THEMES: ReadonlyArray<readonly [string, Readonly<Record<string, string>>]> = [
  ['light', DOCS_TOKENS.base],
  ['dark', { ...DOCS_TOKENS.base, ...DOCS_TOKENS.modes?.dark }],
  ['high contrast', { ...DOCS_TOKENS.base, ...DOCS_TOKENS.modes?.contrast }],
  [
    'high contrast dark',
    { ...DOCS_TOKENS.base, ...DOCS_TOKENS.modes?.dark, ...DOCS_TOKENS.modes?.darkContrast },
  ],
];

describe('the tokens', () => {
  it('follow the WebKrnl rules and have the colors of the deck', () => {
    expect(() => checkTokens(DOCS_TOKENS)).not.toThrow();
    expect(DOCS_TOKENS.base['color.page']).toBe('#d2d5ee');
    expect(DOCS_TOKENS.base['color.text']).toBe('#062e58');
    expect(DOCS_TOKENS.modes?.dark?.['color.code-bg']).toBe('#262335');
    expect(DOCS_TOKENS.modes?.contrast?.['color.primary']).toBe('#0f4a85');
    expect(DOCS_TOKENS.modes?.darkContrast?.['color.primary']).toBe('#6fc3df');
    expect(DOCS_TOKENS.base['font.family.heading']).toContain('Instrument Serif');
    expect(DOCS_TOKENS.base['font.family.body']).toContain('Wire One');
    expect(DOCS_TOKENS.base['font.family.code']).toContain('JetBrains Mono');
  });

  it.each(THEMES)('meet WCAG AA contrast for text, links and code in the %s theme', (_, tokens) => {
    const page = tokens['color.page'] as string;
    const panel = tokens['color.panel-solid'] as string;
    const code = tokens['color.code-bg'] as string;
    const prose = Number(tokens['text.opacity.prose']);
    const pairs: Array<[string, string, string]> = [
      ['text on the page', tokens['color.text'] as string, page],
      ['prose on the page', seen(tokens['color.text'] as string, page, prose), page],
      ['muted text on the page', seen(tokens['color.text-muted'] as string, page), page],
      ['muted text on a panel', seen(tokens['color.text-muted'] as string, panel), panel],
      ['the accent on a panel', tokens['color.primary'] as string, panel],
      ['code text', tokens['color.code-text'] as string, code],
    ];
    for (const name of [
      'keyword',
      'control',
      'type',
      'variable',
      'function',
      'string',
      'number',
      'comment',
    ]) {
      pairs.push([`code ${name}`, tokens[`code.${name}`] as string, code]);
    }
    const failures = pairs
      .map(([label, front, back]) => [label, contrastRatio(front, back)] as const)
      .filter(([, ratio]) => ratio < 4.5);
    expect(failures).toEqual([]);
  });

  it('turn high contrast to full opacity and switch glass off', () => {
    expect(DOCS_TOKENS.modes?.contrast?.['text.opacity.prose']).toBe('1');
    expect(DOCS_TOKENS.modes?.darkContrast?.['glass.blur']).toBe('0px');
    expect(DOCS_TOKENS.modes?.darkContrast?.['color.page-image']).toBe('none');
    expect(DOCS_TOKENS.modes?.dark?.['glass.blur']).toBe('20px');
  });
});

describe('buildTheme', () => {
  it('writes one layered style sheet with the tokens, the glass rules and the icon classes', () => {
    const css = buildTheme().files.get('assets/css/site.css') ?? '';
    expect(css.indexOf('@layer tdc.reset, tdc.tokens')).toBeLessThan(
      css.indexOf('@layer tdc.tokens {'),
    );
    expect(css).toContain(
      ':root[data-color-scheme="dark"]{color-scheme:dark;--ds-color-page:#0a3a6b;',
    );
    expect(css).toContain(':root[data-contrast="more"][data-color-scheme="dark"]{');
    expect(css).toContain(
      ':root:not(#tdc-glass)[data-glass="off"]{--ds-color-panel:var(--ds-color-panel-solid);',
    );
    expect(css).toContain('.tdc-i-class{--tdc-icon:url("../icons/class.svg")}');
    expect(css).toContain('@layer tdc.responsive');
  });

  it('writes the WebKrnl theme script with the tsdocurator extension', () => {
    const script = buildTheme().files.get('assets/js/theme.js') ?? '';
    expect(script).not.toContain('<script');
    expect(script).toContain('localStorage.getItem("platform:theme")');
    expect(script).toContain("r.setAttribute('data-file','')");
    expect(script).toContain('"tdc:notice:icons"');
  });

  it('keeps the favicon for the colors of the system, and changes it with the system (Q-38)', () => {
    /** A link of the head, as far as the script uses it. */
    interface ILink {
      /** The attributes. */
      readonly attributes: Map<string, string>;
      /** Returns an attribute. */
      readonly getAttribute: (name: string) => string | undefined;
      /** Removes an attribute. */
      readonly removeAttribute: (name: string) => void;
      /** Takes the link out of the head. */
      readonly remove: () => void;
    }
    const head: ILink[] = [];
    const linkOf = (scheme: string): ILink => {
      const attributes = new Map([
        ['data-scheme', scheme],
        ['media', `(prefers-color-scheme: ${scheme})`],
      ]);
      const link: ILink = {
        attributes,
        getAttribute: (name) => attributes.get(name),
        removeAttribute: (name) => attributes.delete(name),
        remove: () => {
          if (head.includes(link)) {
            head.splice(head.indexOf(link), 1);
          }
        },
      };
      return link;
    };
    head.push(linkOf('dark'), linkOf('light'));
    const system = {
      matches: true,
      addEventListener: (_type: string, listener: () => void) => (change = listener),
    };
    let change = (): void => undefined;
    // The reader chose the light theme for the pages. The tab still has the colors of the system.
    const theme = 'light';
    const script = buildTheme().files.get('assets/js/theme.js') ?? '';
    const window = { matchMedia: () => system };
    runInNewContext(script.slice(script.indexOf('(function(){var r=')), {
      window,
      matchMedia: () => system,
      location: { protocol: 'https:' },
      localStorage: { getItem: () => null },
      document: {
        documentElement: { setAttribute: () => undefined, getAttribute: () => theme },
        head: { appendChild: (link: ILink) => head.push(link) },
        querySelectorAll: () => [...head],
      },
    });
    const shown = (): unknown[] => head.map((link) => [...link.attributes].flat());
    // The link has no `media`, so a browser that does not know it on an icon shows the right one.
    expect(shown()).toEqual([['data-scheme', 'dark']]);
    system.matches = false;
    change();
    expect(shown()).toEqual([['data-scheme', 'light']]);
    system.matches = true;
    change();
    expect(shown()).toEqual([['data-scheme', 'dark']]);
  });

  it('links Google Fonts by default and none when fonts is false', () => {
    expect(buildTheme().fontsHref).toBe(GOOGLE_FONTS_HREF);
    expect(buildTheme({ fonts: false }).fontsHref).toBeUndefined();
    expect(buildTheme({ fonts: 'fonts/faces.css' }).fontsHref).toBe('fonts/faces.css');
  });

  it('adds project CSS after the layers, so it wins', () => {
    const css = buildTheme({ css: '.tdc-logo{border-radius:50%}' }).files.get(
      'assets/css/site.css',
    );
    expect(css?.trimEnd().endsWith('.tdc-logo{border-radius:50%}')).toBe(true);
  });

  it('warns and shows the notice while icons come from @jetbrains/icons', () => {
    const theme = buildTheme();
    expect(theme.iconNotice).toBe(true);
    expect(theme.warnings).toHaveLength(1);
    expect(theme.warnings[0]).toContain('do not use them in licensed designs');
  });
});

describe('buildIcons', () => {
  /**
   * @summary A temporary folder with a project icon set.
   * @type {string}
   */
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'tsdocurator-icons-'));
    for (const name of Object.keys(DEFAULT_ICONS)) {
      writeFileSync(
        join(dir, `${name}.svg`),
        `<svg viewBox="0 0 16 16"><title>${name}</title></svg>`,
      );
    }
    writeFileSync(join(dir, 'not-svg.svg'), 'hello');
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('maps the kinds and the modifiers of the deck legend to @jetbrains/icons', () => {
    const { map, files, defaultNames } = buildIcons();
    expect(map.class).toEqual({ file: 'class.svg', source: '@jetbrains/icons', icon: 'template' });
    // `map.constructor` would read `Object.prototype.constructor` in the types, so use a Map.
    expect(new Map(Object.entries(map)).get('constructor')).toEqual({
      file: 'constructor.svg',
      source: '@jetbrains/icons',
      icon: 'magic-wand',
    });
    expect(map.static?.icon).toBe('pin-filled');
    expect(defaultNames).toHaveLength(Object.keys(DEFAULT_ICONS).length);
    expect(files.get('assets/icons/class.svg')).toMatch(/^<svg[^>]*fill="currentColor"/);
    expect(files.get('assets/icons/LICENSE-jetbrains-icons.txt')).toContain('Apache License');
    const written = JSON.parse(files.get('assets/icons/map.json') ?? '{}') as Record<
      string,
      IIconEntry
    >;
    expect(Object.keys(written)).toEqual(Object.keys(DEFAULT_ICONS));
  });

  it('replaces single icons, also the one named "constructor"', () => {
    const { map, files, defaultNames } = buildIcons({
      iconOverrides: { class: join(dir, 'class.svg'), constructor: join(dir, 'constructor.svg') },
    });
    expect(map.class).toEqual({ file: 'class.svg', source: 'project' });
    expect(new Map(Object.entries(map)).get('constructor')?.source).toBe('project');
    expect(files.get('assets/icons/class.svg')).toContain('<title>class</title>');
    expect(defaultNames).not.toContain('class');
    expect(defaultNames).toContain('method');
  });

  it('replaces the whole set, and then has no notice and no license file', () => {
    const { defaultNames, files } = buildIcons({ icons: dir });
    expect(defaultNames).toEqual([]);
    expect(files.has('assets/icons/LICENSE-jetbrains-icons.txt')).toBe(false);
    expect(buildTheme({ icons: dir }).warnings).toEqual([]);
  });

  it('refuses unknown names, missing files and files that are not SVG', () => {
    expect(() => buildIcons({ iconOverrides: { kettle: join(dir, 'class.svg') } })).toThrow(
      /not an icon name/,
    );
    expect(() => buildIcons({ iconOverrides: { class: join(dir, 'missing.svg') } })).toThrow(
      /missing/,
    );
    expect(() => buildIcons({ iconOverrides: { class: join(dir, 'not-svg.svg') } })).toThrow(
      /not an SVG/,
    );
  });
});

describe('the reader options of the tsdocurator layer (M5.4)', () => {
  it.each(Object.entries(DEFAULT_ACCENTS))(
    'meets WCAG AA for the %s accent on the panels',
    (_, accent) => {
      expect(
        contrastRatio(accent.light, DOCS_TOKENS.base['color.panel-solid'] as string),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(accent.dark, DOCS_TOKENS.modes?.dark?.['color.panel-solid'] as string),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('has no shadows in high contrast (Q-43)', () => {
    const shadows = Object.keys(DOCS_TOKENS.base).filter((name) => name.startsWith('shadow.'));
    expect(shadows.length).toBeGreaterThan(0);
    for (const mode of [DOCS_TOKENS.modes?.contrast, DOCS_TOKENS.modes?.darkContrast]) {
      expect(shadows.map((name) => mode?.[name])).toEqual(shadows.map(() => 'none'));
    }
    // A shadow with its own colors would stay in high contrast. A ring and a scrim have no blur.
    const css = readFileSync(new URL('../assets/css/theme.css', import.meta.url), 'utf8');
    const own = [...css.matchAll(/(?:box|text)-shadow:\s*([^;]+);|drop-shadow\(([^;]+);/g)]
      .map((match) => match[1] ?? match[2] ?? '')
      .filter(
        (value) => !/^(?:none|var\(--ds-shadow-\w+\)|0 0 0 \w+ var\(--ds-color-\w+\))$/.test(value),
      );
    expect(own).toEqual([]);
  });

  it('writes accent rules that leave high contrast alone, and glass for the light theme', () => {
    const css = appearanceCss(DEFAULT_ACCENTS);
    expect(css).toContain(
      ':root[data-accent="teal"]:not([data-contrast="more"]){--ds-color-primary:#1d6b73;',
    );
    expect(css).toContain(
      ':root[data-accent="teal"]:not([data-contrast="more"])[data-color-scheme="dark"]{--ds-color-primary:#5fd3d0;',
    );
    expect(css).toContain(
      ':root[data-glass="on"][data-color-scheme="light"]:not([data-contrast="more"]){',
    );
    // The contrast of the device wins too, but not over a reader who asks for normal contrast (B-012).
    const [device = '', reader = ''] = css.split(/\n\}\n/);
    expect(device).toMatch(/^@media not all and \(prefers-contrast:more\)\{\n/);
    expect(device).toContain('[data-accent="teal"]');
    expect(device).toContain('[data-glass="on"]');
    const rules = reader.split('\n').filter((rule) => /data-(accent|glass)/.test(rule));
    expect(rules.length).toBe(Object.keys(DEFAULT_ACCENTS).length * 3 + 2);
    expect(rules.filter((rule) => !rule.includes('[data-contrast="normal"]'))).toEqual([]);
    expect(css).toContain(':root[data-width="compact"]{--tdc-content-width:46rem}');
    expect(() => appearanceCss({ 'Bad Name': DEFAULT_ACCENTS.teal as never })).toThrow(RangeError);
    expect(buildTheme().files.get('assets/css/site.css')).toContain('[data-accent="violet"]');
  });

  it('applies the saved options before paint, and only values that match their pattern', () => {
    const script = buildTheme().files.get('assets/js/theme.js') ?? '';
    expect(script).toContain('.fontTokens={"font.size.prose":"1.375rem"');
    expect(script).toContain('"accent":"^[a-z][a-z0-9-]*$"');
    expect(script).toContain('"textStyle":"data-text-style"');
  });

  it('gives the runtime set of accents to the generator', () => {
    expect(Object.keys(buildTheme().accents)).toEqual(Object.keys(DEFAULT_ACCENTS));
    const one = { brand: { label: 'Brand', light: '#7a3db8', dark: '#c9a6f2' } };
    expect(buildTheme({ accents: one }).accents).toBe(one);
  });
});
