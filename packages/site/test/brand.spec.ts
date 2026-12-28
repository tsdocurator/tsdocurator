/**
 * @fileoverview
 * @summary Tests of the logo and the favicon: the image files, their HTML, and the record of a version.
 * @author MathAid
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { brandHtml, brandIcons, isBrand, planBrand } from '../src/brand/index.ts';
import { readBrandImage } from '../src/index.ts';

/**
 * @summary A PNG image with one pixel.
 * @type {Buffer}
 */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * @summary The folder of the images.
 * @type {string}
 */
let dir: string;

/**
 * @summary Writes a file into the folder.
 * @param {string} name The name.
 * @param {string | Buffer} content The content.
 * @returns {string} The path.
 */
function file(name: string, content: string | Buffer): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'tsdocurator-brand-'));
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('readBrandImage', () => {
  it('reads the size of an SVG and of a PNG', () => {
    const sizeOf = (path: string): unknown => {
      const { width, height } = readBrandImage(path);
      return [width, height];
    };
    const svg = (attributes: string): string =>
      file('a.svg', `<?xml version="1.0"?>\n<svg ${attributes}><path d="M0 0"/></svg>`);
    expect(sizeOf(svg('width="120" height="32" viewBox="0 0 60 16"'))).toEqual([120, 32]);
    expect(sizeOf(svg("width='120px' height='32px'"))).toEqual([120, 32]);
    expect(sizeOf(svg('viewBox="0 0 60.5 16" stroke-width="4"'))).toEqual([60.5, 16]);
    expect(sizeOf(svg('width="100%" height="2em" viewBox="0,0,64,32"'))).toEqual([64, 32]);
    expect(sizeOf(svg('xmlns="http://www.w3.org/2000/svg"'))).toEqual([undefined, undefined]);
    expect(sizeOf(file('a.PNG', PIXEL))).toEqual([1, 1]);
  });

  it('refuses a file that is not an image', () => {
    expect(() => readBrandImage(file('.env', 'TOKEN=1'))).toThrow('use an image');
    expect(() => readBrandImage(file('b.json', '{}'))).toThrow('use an image');
    expect(() => readBrandImage(file('b.png', 'TOKEN=1'))).toThrow('not a PNG');
    expect(() => readBrandImage(file('b.svg', 'TOKEN=1'))).toThrow('not an SVG');
    expect(() => readBrandImage(join(dir, 'none.svg'))).toThrow('ENOENT');
  });
});

describe('the brand of a version', () => {
  const place = { folder: '1.0.0', build: 'abc' };
  const url = (path: string): string => `../../${path}`;

  it('shows the first letter of the title when there is no logo', () => {
    expect(planBrand(undefined)).toBeUndefined();
    expect(planBrand({})).toBeUndefined();
    expect(brandHtml(place, '@fx <docs>', 'index.html', url)).toBe(
      '<a class="tdc-brand" href="index.html"><span class="tdc-logo" aria-hidden="true">F</span><span class="tdc-brand-name">@fx &lt;docs&gt;</span></a>',
    );
    expect(brandIcons(place)).toEqual([]);
  });

  it('shows one image, or one for each theme, and keeps the title for screen readers', () => {
    const logo = readBrandImage(file('my logo.svg', '<svg width="120" height="32"/>'));
    const one = planBrand({ logo, favicon: readBrandImage(file('icon.png', PIXEL)) })?.record;
    expect(one).toEqual({
      logo: { path: 'assets/brand/logo.svg', width: 120, height: 32 },
      favicon: { path: 'assets/brand/favicon.png', width: 1, height: 1 },
    });
    expect(isBrand(JSON.parse(JSON.stringify(one)))).toBe(true);
    expect(brandHtml({ ...place, brand: one ?? {} }, 'Fixture', 'index.html', url)).toBe(
      '<a class="tdc-brand" href="index.html"><img class="tdc-logo-image" src="../../1.0.0/assets/brand/logo.svg?v=abc" alt="" width="120" height="32"><span class="tdc-brand-name">Fixture</span></a>',
    );
    expect(brandIcons({ ...place, brand: one ?? {} })).toEqual([
      { path: '1.0.0/assets/brand/favicon.png', build: 'abc', type: 'image/png', sizes: '1x1' },
    ]);

    const two = planBrand({ logo, logoDark: logo, showsTitle: false, favicon: logo })?.record ?? {};
    const html = brandHtml({ ...place, brand: two }, 'Fixture', 'index.html', url);
    expect(html).toContain('class="tdc-logo-image tdc-logo-light"');
    expect(html).toContain('class="tdc-logo-image tdc-logo-dark"');
    expect(html).toContain('<span class="tdc-visually-hidden">Fixture</span>');
    expect(brandIcons({ ...place, brand: two })[0]?.sizes).toBe('any');
  });

  it('has a favicon for each color scheme, the light one last', () => {
    const image = readBrandImage(file('icon.svg', '<svg viewBox="0 0 16 16"/>'));
    const brand = planBrand({ favicon: image, faviconDark: image })?.record ?? {};
    expect(isBrand(brand)).toBe(true);
    expect(brandIcons({ ...place, brand }).map(({ path, scheme }) => [path, scheme])).toEqual([
      ['1.0.0/assets/brand/favicon-dark.svg', 'dark'],
      ['1.0.0/assets/brand/favicon.svg', 'light'],
    ]);
    expect(planBrand({ faviconDark: image })).toBeUndefined();
  });

  it('refuses a record with a path in another folder', () => {
    expect(isBrand({ logo: { path: '../../secret.svg' } })).toBe(false);
    expect(isBrand({ logo: { path: 'assets/brand/logo.svg', width: '1" onload="x' } })).toBe(false);
    expect(isBrand({ favicon: 'assets/brand/logo.svg' })).toBe(false);
    expect(isBrand(null)).toBe(false);
    expect(isBrand({})).toBe(true);
  });
});
