/**
 * @fileoverview
 * @summary Tests of the example files: the format, the files of a workspace, the ids and the problems.
 * @author MathAid
 */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { discoverExamples, discoverResources, parseExamples } from '../src/index.ts';

/**
 * @summary The pnpm fixture. Discovery reads files only, so it needs no install.
 * @type {string}
 */
const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'fixtures',
  'pnpm-workspace',
);

/**
 * @summary The projects of the fixture that the tests read.
 * @type {Array<{ name: string; dir: string }>}
 */
const PROJECTS = [
  { name: 'fx-pnpm-workspace', dir: '' },
  { name: '@fx/lib-barrels', dir: 'packages/lib-barrels' },
];

describe('parseExamples', () => {
  it('reads the title, the intro, and each part of an example', () => {
    const parsed = parseExamples(
      [
        '# Examples: the `queue`',
        '',
        'One paragraph.',
        '',
        '## Take *one* value',
        '',
        '<!-- example id="queue/one" runtime="browser" -->',
        '',
        'The text, with a block:',
        '',
        '```json',
        '{}',
        '```',
        '',
        '```ts file=main.ts',
        "import './other.ts';",
        '```',
        '',
        '```ts file=lib/other.ts',
        '',
        'export {};',
        '```',
        '',
        '```text output',
        'one',
        '',
        'two',
        '```',
        '',
        'After the code.',
      ].join('\r\n'),
    );
    expect(parsed).toEqual({
      title: 'Examples: the `queue`',
      intro: 'One paragraph.',
      examples: [
        {
          id: 'queue/one',
          title: 'Take *one* value',
          runtime: 'browser',
          description: 'The text, with a block:\n\n```json\n{}\n```',
          files: [
            { name: 'main.ts', language: 'ts', code: "import './other.ts';" },
            { name: 'lib/other.ts', language: 'ts', code: '\nexport {};' },
          ],
          output: 'one\n\ntwo',
          notes: 'After the code.',
          line: 5,
        },
      ],
      problems: [],
    });
  });

  it('does not take a heading or a marker from a code block', () => {
    const { examples } = parseExamples(
      '## One\n\n<!-- example id="a/one" runtime="none" -->\n\n```md file=main.md\n## Two\n<!-- example id="a/two" -->\n```\n',
    );
    expect(examples.map((example) => example.id)).toEqual(['a/one']);
    expect(examples[0]?.files[0]?.code).toBe('## Two\n<!-- example id="a/two" -->');
  });

  it('reports a missing marker, a missing id, an unknown runtime and an example with no code', () => {
    const parsed = parseExamples(
      '# E\n\n## No marker\n\n```ts\nrun();\n```\n\n## No id\n\n<!-- example runtime="deno" -->\n\nOnly text.\n',
    );
    expect(parsed.problems.map(({ code, line }) => [code, line])).toEqual([
      ['example-marker', 3],
      ['example-id', 9],
      ['example-runtime', 9],
      ['example-code', 9],
    ]);
    // The only block of code is the entry point, and an unknown runtime is `any`.
    expect(parsed.examples[0]?.files).toEqual([
      { name: 'main.ts', language: 'ts', code: 'run();' },
    ]);
    expect(parsed.examples[1]).toMatchObject({ id: 'no-id', runtime: 'any', files: [] });
  });

  it('reads a text with no marked section as one example, when it is a single-example file', () => {
    const text = '# Take one\n\nText.\n\n## Why\n\nMore.\n\n```js\ntake();\n```\n';
    const { examples, intro } = parseExamples(text, true);
    expect(intro).toBe('');
    expect(examples).toHaveLength(1);
    expect(examples[0]).toMatchObject({
      title: 'Take one',
      description: 'Text.\n\n## Why\n\nMore.',
      files: [{ name: 'main.js', language: 'js', code: 'take();' }],
    });
    const marked = parseExamples(
      '# Two\n\n## A\n\n<!-- example id="t/a" runtime="any" -->\n\n## B\n',
      true,
    );
    expect(marked.examples.map((example) => example.title)).toEqual(['A', 'B']);
  });
});

describe('discoverExamples', () => {
  const found = discoverExamples(FIXTURE, { projects: PROJECTS, skip: ['docs'] });
  const src = 'packages/lib-barrels/src';

  it('finds the files of each project, in path order, with unique ids', () => {
    expect(
      found.files.map((file) => [
        file.path,
        file.project,
        file.title,
        file.examples.map((example) => example.id),
      ]),
    ).toEqual([
      [
        `${src}/EXAMPLES.md`,
        '@fx/lib-barrels',
        'Examples: `@fx/lib-barrels`',
        ['lib-barrels/limit'],
      ],
      [
        `${src}/collections/EXAMPLES.md`,
        '@fx/lib-barrels',
        'Examples: collections',
        [
          'collections/jobs',
          'collections/page',
          `${src}/collections/EXAMPLES.md/an-example-with-no-marker`,
        ],
      ],
      [
        `${src}/collections/priority-queue.example.md`,
        '@fx/lib-barrels',
        'Take the largest value',
        [`${src}/collections/priority-queue.example.md/take-the-largest-value`],
      ],
      [`${src}/text/EXAMPLES.md`, '@fx/lib-barrels', 'Examples: text', ['collections/jobs-2']],
    ]);
  });

  it('reports the problems with the file and the line', () => {
    expect(
      found.diagnostics
        .map((entry) => `${entry.source} ${entry.code} ${entry.file}:${entry.line}`)
        .sort(),
    ).toEqual([
      `example example-id ${src}/text/EXAMPLES.md:5`,
      `example example-marker ${src}/collections/EXAMPLES.md:42`,
      `example example-runtime ${src}/text/EXAMPLES.md:5`,
    ]);
  });

  it('leaves out the files of `exclude`', () => {
    const { files } = discoverExamples(FIXTURE, {
      projects: PROJECTS,
      exclude: ['packages/*/src/collections/**', '**/text/EXAMPLES.md'],
    });
    expect(files.map((file) => file.path)).toEqual([`${src}/EXAMPLES.md`]);
  });

  it('gives the links of example files to the resources, and never makes a resource of one', () => {
    const paths = found.files.map((file) => file.path);
    const { resources, references } = discoverResources(FIXTURE, {
      folders: [],
      readme: false,
      projects: PROJECTS,
      examples: paths,
    });
    // The guide is there because an example links to it. The guide has a translation.
    expect(resources.map((resource) => resource.path)).toContain('docs/GUIDE.md');
    expect(resources.filter((resource) => paths.includes(resource.path))).toEqual([]);
    expect(
      references
        .filter((reference) => paths.includes(reference.file))
        .map(({ target, file, line }) => `${target} ${file}:${line}`),
    ).toEqual([`limit ${src}/EXAMPLES.md:9`, `NoSuchExample ${src}/text/EXAMPLES.md:9`]);
  });
});
