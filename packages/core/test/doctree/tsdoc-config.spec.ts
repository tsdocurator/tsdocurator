/**
 * @fileoverview
 * @summary Tests of `readTsdocConfig`, `createTagRegistry`, `validateTagDefinition` and the plugin `tag` hook.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  createTagRegistry,
  definePlugin,
  readTsdocConfig,
  validatePlugin,
  validateTagDefinition,
} from '../../src/index.ts';

describe('readTsdocConfig', () => {
  it('reads tag definitions of each syntax kind', () => {
    const config = readTsdocConfig({
      tagDefinitions: [
        { tagName: '@route', syntaxKind: 'block' },
        { tagName: '@term', syntaxKind: 'inline' },
        { tagName: '@stable', syntaxKind: 'modifier' },
      ],
    });
    expect(config.problems).toEqual([]);
    expect(config.definitions).toEqual([
      { name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] },
      { name: 'term', syntax: 'text', placements: ['inline'], standards: ['custom'] },
      { name: 'stable', syntax: 'modifier', placements: ['block'], standards: ['custom'] },
    ]);
  });

  it('reads the files of extends first, once each, with no loop', () => {
    const files: Record<string, unknown> = {
      'a.json': { extends: ['b.json'], tagDefinitions: [{ tagName: '@a', syntaxKind: 'block' }] },
      'b.json': { extends: ['a.json'], tagDefinitions: [{ tagName: '@b', syntaxKind: 'block' }] },
    };
    const config = readTsdocConfig({ extends: ['a.json'] }, (path) => files[path]);
    expect(config.definitions.map((definition) => definition.name)).toEqual(['b', 'a']);
    expect(config.problems).toEqual([]);
  });

  it('reports each problem and continues', () => {
    const config = readTsdocConfig(
      {
        extends: ['missing.json', 3],
        noStandardTags: true,
        tagDefinitions: [
          { tagName: 'route', syntaxKind: 'block' },
          { tagName: '@x', syntaxKind: 'odd' },
          { tagName: '@y', syntaxKind: 'constructor' },
        ],
      },
      () => {
        throw new Error('not found');
      },
    );
    expect(config.noStandardTags).toBe(true);
    expect(config.definitions).toEqual([]);
    expect(config.problems).toHaveLength(5);
    // The name of the file can stand in the middle of a message, so it has no capital.
    expect(config.problems.filter((problem) => problem.includes('The tsdoc.json'))).toEqual([]);
  });

  it('reports an extends entry when there is no loader', () => {
    expect(readTsdocConfig({ extends: ['a.json'] }).problems).toEqual([
      '"extends" in the tsdoc.json file names "a.json", but no loader was given.',
    ]);
    expect(readTsdocConfig([]).problems).toEqual([
      'The content of the tsdoc.json file is not a JSON object.',
    ]);
  });
});

describe('createTagRegistry', () => {
  it('adds tsdoc.json tags and then plugin tags to the standard tags', () => {
    const plugin = definePlugin({
      name: 'routes',
      schemaVersion: '0.1.0',
      hooks: {
        tag: {
          definitions: [
            { name: 'route', syntax: 'reference', placements: ['block'], standards: ['custom'] },
          ],
        },
      },
    });
    const tsdoc = readTsdocConfig({ tagDefinitions: [{ tagName: '@route', syntaxKind: 'block' }] });
    const registry = createTagRegistry({ tsdoc, plugins: [plugin] });
    expect(registry.has('param')).toBe(true);
    expect(registry.get('route')?.syntax).toBe('reference');
  });

  it('keeps the definition of a standard tag that tsdoc.json defines again', () => {
    const tagDefinitions = [
      { tagName: '@template', syntaxKind: 'block', allowMultiple: true },
      { tagName: '@linkcode', syntaxKind: 'inline', allowMultiple: true },
    ];
    const standard = createTagRegistry();
    for (const noStandardTags of [false, true]) {
      const registry = createTagRegistry({
        tsdoc: readTsdocConfig({ noStandardTags, tagDefinitions }),
      });
      expect(registry.get('template')).toEqual(standard.get('template'));
      expect(registry.get('linkcode')).toEqual(standard.get('linkcode'));
      expect(registry.has('param')).toBe(!noStandardTags);
    }
  });

  it('has no standard tags when tsdoc.json sets noStandardTags', () => {
    const tsdoc = readTsdocConfig({
      noStandardTags: true,
      tagDefinitions: [{ tagName: '@a', syntaxKind: 'modifier' }],
    });
    expect(
      createTagRegistry({ tsdoc })
        .definitions()
        .map((definition) => definition.name),
    ).toEqual(['a']);
  });
});

describe('tag definitions in plugins', () => {
  it('validates a definition', () => {
    expect(
      validateTagDefinition({
        name: 'route',
        syntax: 'text',
        placements: ['block'],
        standards: ['custom'],
      }),
    ).toEqual([]);
    expect(
      validateTagDefinition({
        name: '@route',
        syntax: 'odd',
        placements: [],
        standards: ['other'],
        canonical: '',
      }),
    ).toHaveLength(5);
    expect(validateTagDefinition(null)).toEqual(['The tag definition is not an object.']);
  });

  it('refuses a tag hook with no definitions array or with a bad definition', () => {
    const base = { name: 'p', schemaVersion: '0.1.0' };
    expect(validatePlugin({ ...base, hooks: { tag: {} } })).toEqual([
      'The "tag" hook has no "definitions" array.',
    ]);
    const problems = validatePlugin({ ...base, hooks: { tag: { definitions: [{ name: 'x' }] } } });
    expect(problems.every((problem) => problem.startsWith('Tag definition 1:'))).toBe(true);
    expect(problems.length).toBeGreaterThan(0);
  });
});
