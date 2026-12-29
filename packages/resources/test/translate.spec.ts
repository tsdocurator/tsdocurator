/**
 * @fileoverview
 * @summary Tests of translated documents. The tests cover the text parts, the marks of the parts
 * with no translation, the HTML of a translation, and the ids of the headings.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  documentHash,
  documentHeading,
  documentParts,
  hasPart,
  inlineText,
  partText,
  renderMarkdown,
  type IRenderedMarkdown,
} from '../src/index.ts';

/**
 * @summary Renders a document with some French translations.
 * @param {string} source The Markdown.
 * @param {Readonly<Record<string, string>>} french The translations, by text part.
 * @returns {IRenderedMarkdown} The rendered document.
 */
function inFrench(source: string, french: Readonly<Record<string, string>>): IRenderedMarkdown {
  return renderMarkdown(source, {
    dropTitle: true,
    translation: {
      of: (text) => french[text],
      attributes: { lang: 'en', dir: 'ltr' },
      note: 'Non traduit',
    },
  });
}

/**
 * @summary The marks of a part with no translation.
 * @type {string}
 */
const MARK = ' lang="en" dir="ltr" data-untranslated="Non traduit"';

describe('documentParts', () => {
  it('lists headings, paragraphs, list items and cells, each one time', () => {
    const source = [
      '# Start',
      'One\nparagraph.',
      '- First\n- Second\n  - First',
      '| Key | Value |\n| --- | --- |\n| Name | First |',
      '> A quote.',
    ].join('\n\n');
    expect(documentParts(source)).toEqual([
      'Start',
      'One paragraph.',
      'First',
      'Second',
      'Key',
      'Value',
      'Name',
      'A quote.',
    ]);
    expect(documentParts(source, { dropTitle: true })[0]).toBe('One paragraph.');
  });

  it('leaves out code, HTML blocks, package names, versions and numbers', () => {
    const source = [
      '```ts\nconst text = 1;\n```',
      '<p align="center">Tagline</p>',
      '`pnpm install`',
      '{@link Queue}',
      '## @fx/lib-barrels',
      '## v1.0.0-rc.1 (2026-01-01)',
      '| 12 | src/index.ts |\n| --- | --- |',
    ].join('\n\n');
    expect(documentParts(source)).toEqual([]);
    expect(hasPart('{@link Queue | the queue}')).toBe(true);
    expect(hasPart('![A logo](logo.svg)')).toBe(true);
    expect(hasPart('`Queue`')).toBe(false);
  });

  it('gives a wrapped paragraph and the same paragraph on one line the same text', () => {
    expect(partText('One\n  two')).toBe('One two');
    expect(partText('One  \ntwo\\\nthree')).toBe('One\\\ntwo\\\nthree');
  });

  it('reads the title as Markdown and as text', () => {
    expect(documentHeading('Intro.\n\n# The `Queue` class\n')).toBe('The `Queue` class');
    expect(documentHeading('## Only a section')).toBeUndefined();
    expect(inlineText('The `Queue` *class*')).toBe('The Queue class');
  });
});

describe('renderMarkdown with the translations of a catalog', () => {
  it('puts the translations in the structure of the source', () => {
    const out = inFrench(
      '- One\n- Two\n\n| Key |\n| --- |\n| `a` |\n\nSee [it][ref].\n\n[ref]: a.md',
      {
        One: 'Un',
        Two: 'Deux',
        Key: 'Clé',
        'See [it][ref].': 'Voir [ceci][ref].',
      },
    );
    expect(out.html).toContain('<li>Un</li>\n<li>Deux</li>');
    expect(out.html).toContain('<th>Clé</th>');
    expect(out.html).toContain('<p>Voir <a href="a.md">ceci</a>.</p>');
    expect(out.html).not.toContain('data-untranslated');
    expect(out.parts).toEqual({ translated: 4, untranslated: 0 });
  });

  it('marks a block with no translation, and each such part of a block that has some', () => {
    const out = inFrench('Text.\n\n- One\n- Two\n\n> Quote.', { One: 'Un' });
    expect(out.html).toContain(`<p${MARK}>Text.</p>`);
    expect(out.html).toContain(`<li>Un</li>\n<li><span${MARK}>Two</span></li>`);
    expect(out.html).toContain(`<blockquote${MARK}>\n<p>Quote.</p>`);
    expect(out.parts).toEqual({ translated: 1, untranslated: 3 });
  });

  it('marks nothing when no part has a translation, so the page can mark the document', () => {
    const out = inFrench('## A\n\nText.', {});
    expect(out.html).toBe('<h2 id="a">A</h2>\n<p>Text.</p>\n');
    expect(out.parts).toEqual({ translated: 0, untranslated: 2 });
    expect(renderMarkdown('Text.').parts).toBeUndefined();
  });

  it('keeps the ids of the source on translated headings, and marks the others', () => {
    const out = inFrench('## Install\n\n## Next steps', { Install: 'Installer' });
    expect(out.html).toContain('<h2 id="install">Installer</h2>');
    expect(out.html).toContain(
      '<h2 id="next-steps" lang="en" dir="ltr" data-untranslated-heading="Non traduit">',
    );
    expect(out.headings).toEqual([
      { level: 2, id: 'install', text: 'Installer' },
      { level: 2, id: 'next-steps', text: 'Next steps', untranslated: true },
    ]);
  });

  it('gives an image with no translated text its language, but no note', () => {
    const out = inFrench('![A logo](logo.svg)\n\nText.', { 'Text.': 'Texte.' });
    expect(out.html).toContain('<p lang="en" dir="ltr"><img src="logo.svg" alt="A logo"');
    expect(out.html).not.toContain('data-untranslated');
  });

  it('shows the HTML of a translation as text, except closed elements with no attributes', () => {
    const render = (text: string): string => inFrench('Text.', { 'Text.': text }).html;
    expect(render('Touche <kbd>Entrée</kbd><br>fin')).toBe(
      '<p>Touche <kbd>Entrée</kbd><br>fin</p>\n',
    );
    expect(render('<script>alert(1)</script>')).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n',
    );
    expect(render('<b onclick="x()">a</b>')).toContain('&lt;b onclick=');
    expect(render('<img src=x onerror=x()>')).not.toContain('<img');
    // An element that stays open, or that closes in the wrong order, is text.
    expect(render('<b>a')).toBe('<p>&lt;b&gt;a</p>\n');
    expect(render('<b><i>a</b></i>')).not.toContain('<b>');
    expect(render('</b>a<b>')).not.toContain('<b>');
    expect(render('[a](javascript:alert(1))')).not.toContain('<a');
    // Markdown blocks are not possible in a part, so a translation cannot change the structure.
    expect(render('# Grand')).toBe('<p># Grand</p>\n');
  });
});

describe('renderMarkdown with a whole-file translation', () => {
  const source = renderMarkdown('## Install\n\n### Now\n\n## Use');

  it('gives the same headings the ids of the source, and keeps their own ids beside them', () => {
    const out = renderMarkdown('## Installer\n\n### Now\n\n## Utiliser', {
      sourceHeadings: source.headings,
    });
    expect(out.html).toBe(
      '<h2 id="install"><span class="tdc-anchor" id="installer"></span>Installer</h2>\n' +
        '<h3 id="now">Now</h3>\n' +
        '<h2 id="use"><span class="tdc-anchor" id="utiliser"></span>Utiliser</h2>\n',
    );
    expect(out.headings.map((heading) => heading.text)).toEqual(['Installer', 'Now', 'Utiliser']);
  });

  it('never repeats an id, also when a translated text is the id of another heading', () => {
    const out = renderMarkdown('## Use\n\n### Use\n\n## Install', {
      sourceHeadings: source.headings,
    });
    const ids = [...out.html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toEqual(['install', 'now', 'use']);
  });

  it('keeps its own ids when the headings differ', () => {
    const out = renderMarkdown('## Installer\n\n## Utiliser', { sourceHeadings: source.headings });
    expect(out.headings.map((heading) => heading.id)).toEqual(['installer', 'utiliser']);
  });
});

describe('documentHash', () => {
  it('changes with the title and the body, and not with white space at the end', () => {
    const hash = documentHash('Start', 'Text.\n');
    expect(hash).toMatch(/^[0-9a-f]{12}$/);
    expect(documentHash('Start', '\nText.\n\n')).toBe(hash);
    expect(documentHash('Begin', 'Text.\n')).not.toBe(hash);
    expect(documentHash('Start', 'Text!\n')).not.toBe(hash);
  });
});
