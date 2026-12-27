/**
 * @fileoverview
 * @summary Tests of the templates: the files of each framework, the placeholders, and the copy for the updates.
 * @author MathAid
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isAppProject } from '@tsdocurator/workspace';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApp, FRAMEWORKS } from '../src/index.ts';

/**
 * @summary The folder of the test.
 * @type {string}
 */
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tsdocurator-app-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('createApp', () => {
  it.each(FRAMEWORKS)('writes a %s project with no placeholder left', (framework) => {
    const app = join(root, 'My docs');
    const files = createApp({ app, root, framework, title: 'Queues & <more>' });
    expect(files).toContain('.gitignore');
    expect(files).not.toContain('_gitignore');
    for (const file of files) {
      expect(readFileSync(join(app, file), 'utf8'), file).not.toMatch(/\{\{\w+\}\}/);
    }
    const manifest = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')) as {
      /** The name of the package. */
      name: string;
      /** The commands. */
      scripts: Record<string, string>;
    };
    expect(manifest.name).toBe('my-docs');
    expect(manifest.scripts['docs']).toBe('tsdocurator build .. --app .');
    const readme = readFileSync(join(app, 'README.md'), 'utf8');
    // The README names the file with the parts of a page, and the place of the document.
    const shell = /`(src\/[^`]+)`\s+\| you\s+\| The parts/.exec(readme)?.[1];
    const place = /`([^`]+)`\s+\| you\s+\| The document/.exec(readme)?.[1] ?? '-';
    expect(files).toContain(shell);
    expect(files.some((file) => file.startsWith(place))).toBe(true);
    expect(readme).toMatch(/## Put it on a server\n\n\S[^]*`\/docs\/`/);
    expect(files.filter((file) => file.startsWith('_'))).toEqual([]);
  });

  it.each(FRAMEWORKS)('gives the %s project a document that starts the app', (framework) => {
    const app = join(root, 'docs-app');
    const files = createApp({ app, root, framework, title: "Queues & <more>, 'quoted'" });
    const read = (path: string): string => readFileSync(join(app, path), 'utf8');
    if (framework === 'astro') {
      // A document for each page needs the title in a string of the layout.
      expect(files).not.toContain('index.html');
      const layout = read('src/layouts/Docs.astro');
      expect(layout).toContain("title = 'Queues & <more>, \\'quoted\\''");
      expect(layout.indexOf('boot.js')).toBeLessThan(layout.indexOf('main.ts'));
      return;
    }
    const index = read('index.html');
    expect(index).toContain('<title>Queues &amp; &lt;more&gt;, ');
    expect(index).toContain('src="/tsdocurator-data/boot.js"');
    // The builder of Angular adds the script of the app to the document.
    const entry =
      framework === 'angular'
        ? /"browser": "([^"]+\.ts)"/.exec(read('angular.json'))?.[1]
        : /src="\/(src\/main\.tsx?)"/.exec(index)?.[1];
    expect(files).toContain(entry);
  });

  it('marks the project, and keeps the first copy of every file for the updates', () => {
    const app = join(root, 'docs-app');
    expect(isAppProject(app)).toBe(false);
    const files = createApp({ app, root, framework: 'vue', title: 'Queues' });
    expect(isAppProject(app)).toBe(true);
    const record = JSON.parse(readFileSync(join(app, '.tsdocurator/app.json'), 'utf8')) as {
      /** The framework. */
      framework: string;
      /** The text of each file. */
      files: Record<string, string>;
    };
    expect(record.framework).toBe('vue');
    expect(Object.keys(record.files)).toEqual(files);
    for (const [path, text] of Object.entries(record.files)) {
      expect(readFileSync(join(app, path), 'utf8'), path).toBe(text);
    }
  });

  it('does not write into a folder that has files', () => {
    writeFileSync(join(root, 'mine.txt'), 'mine');
    expect(() => createApp({ app: root, root, framework: 'react', title: 'x' })).toThrow(
      /has files/,
    );
    expect(existsSync(join(root, 'package.json'))).toBe(false);
  });

  it('writes a path with a space as one word of the command', () => {
    const app = join(root, 'docs-app');
    createApp({ app, root: join(root, 'my code'), framework: 'vanilla', title: 'x' });
    const manifest = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')) as {
      /** The commands. */
      scripts: Record<string, string>;
    };
    expect(manifest.scripts['docs']).toBe('tsdocurator build "../my code" --app .');
  });
});
