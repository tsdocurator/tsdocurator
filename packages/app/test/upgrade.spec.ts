/**
 * @fileoverview
 * @summary Tests of `upgradeApp`: the merge of lines and of JSON, and a project whose template is older than the one of today.
 * @author MathAid
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApp, FRAMEWORKS, hasNewTemplate, upgradeApp } from '../src/index.ts';
import { mergeJson, mergeLines } from '../src/merge/index.ts';

/** The file with the first copy of the template. */
const RECORD = '.tsdocurator/app.json';

/**
 * @summary The folder of the test.
 * @type {string}
 */
let root: string;

/**
 * @summary The project.
 * @type {string}
 */
let app: string;

/**
 * @summary Reads a file of the project.
 * @param {string} path The path.
 * @returns {string} The text.
 */
function read(path: string): string {
  return readFileSync(join(app, path), 'utf8');
}

/**
 * @summary Writes a file of the project.
 * @param {string} path The path.
 * @param {string} text The text.
 * @returns {void}
 */
function write(path: string, text: string): void {
  mkdirSync(dirname(join(app, path)), { recursive: true });
  writeFileSync(join(app, path), text);
}

/**
 * @summary Makes the project look as if an older template made it.
 * @param {string} path The file that was different.
 * @param {((text: string) => string) | undefined} change Makes the older text from the text of today, or `undefined` for a file that the older template did not have.
 * @returns {void}
 */
function makeOlder(path: string, change: ((text: string) => string) | undefined): void {
  const record = JSON.parse(read(RECORD)) as {
    /** The text of each file. */
    files: Record<string, string>;
  };
  if (change === undefined) {
    delete record.files[path];
    unlinkSync(join(app, path));
  } else {
    const older = change(record.files[path] ?? '');
    expect(older, path).not.toBe(record.files[path]);
    record.files[path] = older;
    write(path, older);
  }
  write(RECORD, JSON.stringify(record));
}

/**
 * @summary Runs the update, and gives a short text for each file.
 * @returns {string[]} The state and the path of each file.
 */
function upgrade(): string[] {
  return upgradeApp(app).map(({ state, path }) => `${state} ${path}`);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tsdocurator-upgrade-'));
  app = join(root, 'docs-app');
  createApp({ app, root, framework: 'vue', title: 'Queues' });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('mergeLines', () => {
  it('takes the change of each side', () => {
    const base = 'a\nb\nc\nd\ne\n';
    expect(mergeLines(base, 'a\nB\nc\nd\ne\n', 'a\nb\nc\nd\nE\nf\n')).toEqual({
      text: 'a\nB\nc\nd\nE\nf\n',
      conflicts: 0,
    });
    expect(mergeLines(base, 'mine\na\nb\nc\nd\ne\n', 'a\nb\nd\ne\n').text).toBe(
      'mine\na\nb\nd\ne\n',
    );
    // Both made the same change.
    expect(mergeLines(base, 'a\nX\nc\nd\ne\n', 'a\nX\nc\nd\ne\nf\n')).toEqual({
      text: 'a\nX\nc\nd\ne\nf\n',
      conflicts: 0,
    });
  });

  it('keeps both changes of the same place, with the marks of git', () => {
    const merged = mergeLines('a\nb\nc\n', 'a\nmine\nsame\nc\n', 'a\nnew\nsame\nc\n');
    expect(merged).toEqual({
      text: 'a\n<<<<<<< yours\nmine\n=======\nnew\n>>>>>>> template\nsame\nc\n',
      conflicts: 1,
    });
  });

  it('gives a side back when the other one has no change, for many texts', () => {
    // A small generator with a fixed start, so a failure comes again.
    let seed = 7;
    const next = (limit: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    const text = (): string =>
      Array.from({ length: next(12) }, () => 'abcd'.charAt(next(4))).join('\n');
    for (let count = 0; count < 2000; count += 1) {
      const [base, other] = [text(), text()];
      expect(mergeLines(base, other, base)).toEqual({ text: other, conflicts: 0 });
      expect(mergeLines(base, base, other)).toEqual({ text: other, conflicts: 0 });
      expect(mergeLines(base, other, other)).toEqual({ text: other, conflicts: 0 });
      // No line of the user is lost, whatever the template does.
      const [ours, theirs] = [text(), text()];
      const lines = mergeLines(base, ours, theirs).text.split('\n');
      const added = ours.split('\n').filter((line) => !base.split('\n').includes(line));
      expect(added.every((line) => lines.includes(line))).toBe(true);
    }
  });
});

describe('mergeJson', () => {
  it('merges keys whose lines touch, and keeps the order and the format of the user', () => {
    const base = '{\n  "d": {\n    "vite": "8.0.0"\n  }\n}\n';
    const ours = '{\n    "d": {\n        "mine": "1.0.0",\n        "vite": "8.0.0"\n    }\n}\n';
    const theirs = '{\n  "d": {\n    "vite": "8.4.0",\n    "vue": "3.5.0"\n  }\n}\n';
    expect(mergeJson(base, ours, theirs)).toEqual({
      text: '{\n    "d": {\n        "mine": "1.0.0",\n        "vite": "8.4.0",\n        "vue": "3.5.0"\n    }\n}\n',
      conflicts: [],
    });
  });

  it('keeps the format of a list when the lines are enough', () => {
    const base = '{\n  "lib": ["DOM"],\n  "x": 1,\n  "y": 1\n}\n';
    const ours = base.replace('["DOM"]', '["DOM", "ES2023"]');
    const merged = mergeJson(base, ours, base.replace('"y": 1', '"y": 2'));
    expect(merged?.text).toBe('{\n  "lib": ["DOM", "ES2023"],\n  "x": 1,\n  "y": 2\n}\n');
  });

  it('keeps the value of the user for a conflict, and says both', () => {
    const merged = mergeJson('{"a":1,"b":1,"c":1}', '{"a":5,"c":7}', '{"a":2,"b":2}');
    expect(JSON.parse(merged?.text ?? '')).toEqual({ a: 5, c: 7 });
    expect(merged?.conflicts).toEqual([
      { path: 'a', ours: '5', theirs: '2' },
      { path: 'b', theirs: '2' },
      { path: 'c', ours: '7' },
    ]);
  });

  it('leaves a file with comments, or with no object, to the lines', () => {
    expect(mergeJson('{}', '{ /* mine */ }', '{"a":1}')).toBeUndefined();
    expect(mergeJson('[]', '[1]', '[2]')).toBeUndefined();
  });

  it('has no key of the prototype', () => {
    const merged = mergeJson('{}', '{"__proto__":{"mine":1}}', '{"constructor":1}');
    expect(merged?.text).toContain('"__proto__"');
    expect(({} as Record<string, unknown>)['mine']).toBeUndefined();
  });
});

describe('upgradeApp', () => {
  it.each(FRAMEWORKS)('has nothing to do for a new %s project', (framework) => {
    const other = join(root, framework);
    createApp({ app: other, root, framework, title: 'Queues & <more>' });
    const before = readFileSync(join(other, RECORD), 'utf8');
    expect(hasNewTemplate(other)).toBe(false);
    expect(upgradeApp(other)).toEqual([]);
    expect(readFileSync(join(other, RECORD), 'utf8')).toBe(before);
  });

  it('brings the changes of the template to the files that the user did not change', () => {
    const today = {
      vite: read('vite.config.ts'),
      css: read('src/style.css'),
      record: read(RECORD),
    };
    makeOlder('vite.config.ts', (text) => `// older\n${text}`);
    makeOlder('src/style.css', undefined);
    write('src/mine.ts', 'export const mine = 1;\n');
    expect(hasNewTemplate(app)).toBe(true);
    expect(upgrade()).toEqual(['added src/style.css', 'updated vite.config.ts']);
    expect(read('vite.config.ts')).toBe(today.vite);
    expect(read('src/style.css')).toBe(today.css);
    expect(read('src/mine.ts')).toContain('mine');
    expect(read(RECORD)).toBe(today.record);
    expect(upgrade()).toEqual([]);
  });

  it('keeps the changes of the user beside the changes of the template', () => {
    makeOlder('package.json', (text) => text.replace(/"vite": "[^"]+"/, '"vite": "^8.0.0"'));
    makeOlder('src/App.vue', (text) => text.replace('class="tdc-skip"', 'class="tdc-older"'));
    write(
      'package.json',
      read('package.json').replace('"dependencies": {', '"dependencies": {\n    "mine": "1.0.0",'),
    );
    write('src/App.vue', read('src/App.vue').replace('v-html="page.header"', 'data-mine'));
    expect(upgrade()).toEqual(['merged package.json', 'merged src/App.vue']);
    const manifest = JSON.parse(read('package.json')) as {
      /** The packages of the app. */
      dependencies: Record<string, string>;
      /** The packages of the build. */
      devDependencies: Record<string, string>;
    };
    expect(manifest.dependencies['mine']).toBe('1.0.0');
    expect(manifest.devDependencies['vite']).not.toBe('^8.0.0');
    expect(read('src/App.vue')).toContain('class="tdc-skip"');
    expect(read('src/App.vue')).toContain('data-mine');
  });

  it('names a conflict, keeps both changes, and does not ask again', () => {
    makeOlder('package.json', (text) => text.replace(/"vite": "[^"]+"/, '"vite": "^8.0.0"'));
    makeOlder('index.html', (text) => text.replace('data-routing="history"', 'data-older'));
    write('package.json', read('package.json').replace('"vite": "^8.0.0"', '"vite": "^7.0.0"'));
    write('index.html', read('index.html').replace('data-older', 'data-mine'));
    const changes = upgradeApp(app);
    expect(changes.map(({ state, path }) => [state, path])).toEqual([
      ['conflict', 'index.html'],
      ['conflict', 'package.json'],
    ]);
    expect(changes[0]?.notes.join()).toContain('Look for "<<<<<<< yours"');
    expect(changes[1]?.notes.join()).toMatch(
      /"devDependencies\.vite": you have "\^7\.0\.0", and the template has "\^\d/,
    );
    expect(read('index.html')).toMatch(
      /<<<<<<< yours\n.*data-mine.*\n=======\n.*data-routing="history".*\n>>>>>>> template/,
    );
    expect(JSON.parse(read('package.json'))).toMatchObject({ devDependencies: { vite: '^7.0.0' } });
    expect(upgrade()).toEqual([]);
  });

  it('does not bring back a file that the user removed, and keeps one that only the user has now', () => {
    makeOlder('src/style.css', (text) => `/* older */\n${text}`);
    unlinkSync(join(app, 'src/style.css'));
    // Two files that the template of today does not have.
    const record = JSON.parse(read(RECORD)) as {
      /** The text of each file. */
      files: Record<string, string>;
    };
    Object.assign(record.files, { 'old.ts': 'old', 'changed.ts': 'old', '../outside.ts': 'old' });
    write(RECORD, JSON.stringify(record));
    write('old.ts', 'old');
    write('changed.ts', 'mine');
    write('../outside.ts', 'old');
    const changes = upgradeApp(app);
    expect(changes.map(({ state, path }) => [state, path])).toEqual([
      ['kept', 'changed.ts'],
      ['removed', 'old.ts'],
      ['kept', 'src/style.css'],
    ]);
    expect(changes[2]?.notes.join()).toContain('You removed it');
    expect(['old.ts', 'src/style.css'].filter((path) => existsSync(join(app, path)))).toEqual([]);
    expect(read('changed.ts')).toBe('mine');
    // A record can come from another person, so it never reaches a file outside the project.
    expect(read('../outside.ts')).toBe('old');
  });

  it('sees no change of the user in the line breaks of Windows, and keeps them', () => {
    const today = read('vite.config.ts');
    makeOlder('vite.config.ts', (text) => `// older\n${text}`);
    write('vite.config.ts', read('vite.config.ts').replace(/\n/g, '\r\n'));
    expect(upgrade()).toEqual(['updated vite.config.ts']);
    expect(read('vite.config.ts')).toBe(today.replace(/\n/g, '\r\n'));
  });

  it('refuses a folder with no record, or with a broken one, and writes nothing', () => {
    expect(() => upgradeApp(root)).toThrow(/cannot be read/);
    for (const text of ['{}', 'null', '{"framework":"ember","values":{},"files":{}}']) {
      write(RECORD, text);
      expect(() => upgradeApp(app), text).toThrow(/does not have the format/);
      expect(hasNewTemplate(app)).toBe(false);
      expect(read(RECORD)).toBe(text);
    }
  });
});
