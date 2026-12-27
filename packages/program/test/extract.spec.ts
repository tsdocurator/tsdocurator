/**
 * @fileoverview
 * @summary Tests of `extractProject` on the pnpm fixture, with the newest and the oldest tested TypeScript.
 * @description
 * The fixture copy is installed once. Each test reads one project and checks the kinds,
 * modifiers, signatures, types, decorators, docs and exports that the M2 exit criterion
 * names.
 * @author MathAid
 */

import { join } from 'node:path';

import type { IProjectExtraction, ITypeData } from '@tsdocurator/core/model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { extractProject } from '../src/index.ts';
import { PACKAGE_DIR, TYPESCRIPTS, installedFixture, type IInstalledFixture } from './helpers.ts';

/**
 * @summary The installed copy of the pnpm fixture.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

beforeAll(() => {
  fixture = installedFixture('pnpm-workspace');
}, 120_000);

afterAll(() => fixture?.remove());

describe.each(TYPESCRIPTS)(
  'with %s',
  (typescript) => {
    /**
     * @summary Extracts one project of the fixture with the TypeScript of this block.
     * @param {string} config The path of the project config in the fixture.
     * @param {boolean} [includeNonExported=false] Read declarations that no module exports.
     * @returns {IProjectExtraction} The extraction.
     */
    const extract = (config: string, includeNonExported = false): IProjectExtraction =>
      extractProject({
        config: join(fixture.dir, config),
        typescript,
        typescriptFrom: PACKAGE_DIR,
        includeNonExported,
      });

    /**
     * @summary Returns a symbol of an extraction, and fails the test when it is missing.
     * @param {IProjectExtraction} extraction The extraction.
     * @param {string} id The id of the symbol.
     * @returns {ITypeData} The symbol.
     */
    const symbol = (extraction: IProjectExtraction, id: string): ITypeData => {
      const found = extraction.symbols[id];
      expect(found, id).toBeDefined();
      return found as ITypeData;
    };

    it('skips a project with a compile error and reports it', () => {
      const result = extract('packages/lib-broken/tsconfig.json');
      expect(result.status).toBe('failed');
      expect(result.symbols).toEqual({});
      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          code: 2322,
          source: { file: 'src/index.ts', line: 4, column: 9 },
        }),
      ]);
    });

    describe('lib-barrels', () => {
      /**
       * @summary The extraction of the library with nested barrels.
       * @type {IProjectExtraction}
       */
      let result: IProjectExtraction;
      beforeAll(() => {
        result = extract('packages/lib-barrels/tsconfig.json');
      });

      it('is documented with no doc problems', () => {
        expect(result.status).toBe('documented');
        expect(result.docProblems).toEqual([]);
        expect(result.typescriptVersion).toMatch(typescript === 'typescript' ? /^6\./ : /^5\.8\./);
      });

      it('reads a generic class with its members', () => {
        const queue = symbol(result, 'src/collections/priority-queue.ts:PriorityQueue');
        expect(queue).toMatchObject({
          kind: 'class',
          modifiers: ['exported'],
          typeParameters: [{ name: 'T' }],
          heritage: {
            extends: [],
            implements: [
              {
                text: 'ICollection<T>',
                written: true,
                references: [{ start: 0, end: 11, target: 'src/collections/types.ts:ICollection' }],
              },
            ],
          },
          text: 'class PriorityQueue<T> implements ICollection<T>',
        });
        const members = (queue.members ?? []).map((id) => symbol(result, id));
        expect(members.map((member) => [member.kind, member.name])).toEqual([
          ['field', '#heap'],
          ['field', '#compare'],
          ['constructor', 'constructor'],
          ['accessor', 'size'],
          ['method', 'enqueue'],
          ['method', 'dequeue'],
          ['method', 'peek'],
          ['method', 'clear'],
          ['method', 'toArray'],
        ]);
        expect(members[0]?.modifiers).toEqual(['private', 'readonly']);
        expect(members[3]?.modifiers).toEqual(['readonly']);
        const constructor = members[2]?.signatures?.[0];
        expect(constructor?.parameters[1]).toMatchObject({
          name: 'initial',
          optional: true,
          defaultValue: '[]',
        });
        expect(constructor?.returnType).toBeUndefined();
        const peek = members[6];
        expect(peek?.doc?.blocks.map((block) => block.canonicalName)).toEqual(['deprecated']);
        expect(peek?.signatures?.[0]?.returnType).toEqual({ text: 'T | undefined', written: true });
      });

      it('reads a parameter property as a field', () => {
        expect(symbol(result, 'src/collections/ring-buffer.ts:RingBuffer#capacity')).toMatchObject({
          kind: 'field',
          modifiers: ['readonly'],
          type: { text: 'number', written: true },
        });
      });

      it('reads interfaces, function types, generators and async functions', () => {
        expect(symbol(result, 'src/collections/types.ts:ICollection').members).toHaveLength(3);
        expect(symbol(result, 'src/collections/types.ts:Comparator')).toMatchObject({
          kind: 'type-alias',
          type: { text: '(a: T, b: T) => number', written: true },
        });
        expect(symbol(result, 'src/utils/range.ts:range')).toMatchObject({ kind: 'generator' });
        expect(symbol(result, 'src/utils/range.ts:rangeLater').modifiers).toEqual([
          'async',
          'exported',
        ]);
        const pad = symbol(result, 'src/text/format.ts:padStart').signatures?.[0]?.parameters[2];
        expect(pad).toMatchObject({ name: 'fill', optional: true, defaultValue: "' '" });
      });

      it('reads exports, re-exports and file overviews', () => {
        const index = result.modules.find((module) => module.file === 'src/index.ts');
        expect(index?.doc).toBeDefined();
        expect(index?.exports).toEqual(
          expect.arrayContaining([
            { name: 'text', module: 'src/text/index.ts', local: false },
            { name: 'limit', target: 'src/utils/clamp.ts:clamp', local: false },
            {
              name: 'PriorityQueue',
              target: 'src/collections/priority-queue.ts:PriorityQueue',
              local: false,
            },
          ]),
        );
        expect(index?.reexports).toEqual([
          {
            specifier: './collections/index.ts',
            file: 'src/collections/index.ts',
            names: [],
            typeOnly: false,
          },
          {
            specifier: './text/index.ts',
            file: 'src/text/index.ts',
            names: [],
            namespace: 'text',
            typeOnly: false,
          },
          {
            specifier: './utils/clamp.ts',
            file: 'src/utils/clamp.ts',
            names: [{ exported: 'limit', original: 'clamp' }],
            typeOnly: false,
          },
        ]);
        // The text under `@module` is the overview. The body of a comment is its summary.
        const text = result.modules.find((module) => module.file === 'src/text/index.ts');
        expect(text?.doc?.body[0]).toMatchObject({
          text: 'Text helpers. The root entry point exports this barrel as the namespace ',
        });
        // The internal barrel is a module of the project too.
        expect(result.modules.map((module) => module.file)).toContain(
          'src/collections/internal/index.ts',
        );
      });
    });

    it('reads enums, merged namespaces, overloads, constants and a default export', () => {
      const result = extract('packages/lib-flat/tsconfig.json');
      expect(result.status).toBe('documented');
      expect(symbol(result, 'src/math.ts:Direction.North')).toMatchObject({
        kind: 'enum-member',
        value: "'N'",
      });
      expect(symbol(result, 'src/math.ts:angle')).toMatchObject({
        kind: 'function',
        members: ['src/math.ts:angle.toDegrees'],
      });
      expect(symbol(result, 'src/math.ts:PI_5')).toMatchObject({
        kind: 'variable',
        value: '3.14159',
      });
      const capitalize = symbol(result, 'src/strings.ts:capitalize');
      expect(capitalize.signatures).toHaveLength(2);
      expect(capitalize.signatures?.every((signature) => signature.doc !== undefined)).toBe(true);
      expect(symbol(result, 'src/strings.ts:default')).toMatchObject({
        kind: 'object',
        text: 'default',
      });
    });

    it('reads a JavaScript package with JSDoc types', () => {
      const result = extract('packages/lib-js/jsconfig.json');
      expect(result.status).toBe('documented');
      expect(result.modules.every((module) => module.kind === 'module-js')).toBe(true);
      const format = symbol(result, 'src/money.js:formatMoney').signatures?.[0];
      expect(format?.parameters[0]?.type).toEqual({
        text: 'Money',
        written: true,
        references: [{ start: 0, end: 5, target: 'src/money.js:Money' }],
      });
      expect(format?.parameters[1]).toMatchObject({
        name: 'locale',
        optional: true,
        defaultValue: "'en'",
      });
      expect(format?.returnType).toEqual({ text: 'string', written: true });
      // The text after `@fileoverview` is the overview. The text after `@module` is a name.
      expect(result.modules.find((module) => module.file === 'src/index.js')?.doc?.body).toEqual([
        expect.objectContaining({
          text: 'Money helpers in plain JavaScript. The types come from JSDoc.',
        }),
      ]);
      expect(symbol(result, 'src/money.js:Money')).toMatchObject({
        kind: 'object',
        members: ['src/money.js:Money#amount', 'src/money.js:Money#currency'],
      });
    });

    it('reads an application with a decorator and its non-exported declarations', () => {
      const result = extract('apps/web-app/tsconfig.json', true);
      expect(result.status).toBe('documented');
      expect(symbol(result, 'src/services/greeter.ts:Greeter#greet').decorators).toEqual([
        {
          name: 'logged',
          target: 'src/services/greeter.ts:logged',
          arguments: [{ text: "'greeter'", value: 'greeter' }],
        },
      ]);
      expect(symbol(result, 'src/services/greeter.ts:Greeter.count')).toMatchObject({
        kind: 'field',
        modifiers: ['static'],
        value: '0',
      });
      expect(symbol(result, 'src/routes/index.ts:routes').kind).toBe('array');
      expect(symbol(result, 'src/routes/home.ts:home').kind).toBe('object');
      expect(symbol(result, 'src/main.ts:queue').modifiers).toEqual([]);
    });
    // Each test builds a TypeScript program. With the other test files in parallel, one can take over 5 s.
  },
  60_000,
);
