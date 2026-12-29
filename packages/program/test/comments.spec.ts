/**
 * @fileoverview
 * @summary Tests of the comment that a symbol gets when a file has more than one place for it. The
 * cases are parameter properties, overloads, file overviews, typedefs and the keys of an object.
 * @author MathAid
 */

import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IDocComment } from '@tsdocurator/core/doctree';
import type { IProjectExtraction } from '@tsdocurator/core/model';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { extractProject } from '../src/index.ts';
import { PACKAGE_DIR, TYPESCRIPTS } from './helpers.ts';

/**
 * @summary A project in a temporary folder. Each test writes its own file.
 * @type {string}
 */
let root: string;

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'tsdocurator-comments-')));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

/**
 * @summary Returns the text of a comment: its body, then each block with its tag.
 * @param {IDocComment | undefined} doc The comment.
 * @returns {string[]} The parts, or an empty list when there is no comment.
 */
function textOf(doc: IDocComment | undefined): string[] {
  const join = (nodes: IDocComment['body']): string =>
    nodes
      .map((node) => ('text' in node ? node.text : 'code' in node ? node.code : ''))
      .join('')
      .trim();
  return doc === undefined
    ? []
    : [join(doc.body), ...doc.blocks.map((block) => `@${block.name} ${join(block.content)}`)];
}

describe.each(TYPESCRIPTS)(
  'the comment of a symbol, with %s',
  (typescript) => {
    /**
     * @summary Extracts one source file.
     * @param {string} source The text of the file.
     * @param {string} [file] The name of the file. Default: `index.ts`.
     * @returns {IProjectExtraction} The extraction.
     */
    const extract = (source: string, file = 'index.ts'): IProjectExtraction => {
      writeFileSync(join(root, file), source);
      writeFileSync(
        join(root, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            target: 'ES2022',
            module: 'ESNext',
            types: [],
            noEmit: true,
            allowJs: true,
          },
          files: [file],
        }),
      );
      return extractProject({
        config: join(root, 'tsconfig.json'),
        typescript,
        typescriptFrom: PACKAGE_DIR,
      });
    };

    /**
     * @summary Returns the comment problems of an extraction, one line for each.
     * @param {IProjectExtraction} extraction The extraction.
     * @returns {string[]} The code and the line of each problem.
     */
    const problemsOf = (extraction: IProjectExtraction): string[] =>
      extraction.docProblems.map(({ diagnostic, line }) => `${diagnostic.code}:${line}`);

    it('takes the own comment of a parameter property before the @param of its constructor (B-006)', () => {
      const { symbols } = extract(`/** An error. */
export class CycleError extends Error {
  /**
   * Creates the error.
   * @param cycle From the constructor.
   * @param size The size.
   */
  constructor(
    /**
     * @summary The ids along the cycle.
     * @description The first id is at the end too.
     */
    readonly cycle: readonly string[],
    readonly size: number,
  ) {
    super('A cycle.');
  }
}
`);
      expect(textOf(symbols['index.ts:CycleError#cycle']?.doc)).toEqual([
        '',
        '@summary The ids along the cycle.',
        '@description The first id is at the end too.',
      ]);
      expect(textOf(symbols['index.ts:CycleError#size']?.doc)).toEqual(['The size.']);
    });

    it('reads an object type as members, and leaves the comments out of a type (B-011)', () => {
      const result = extract(`/** A job. */
export interface IJob {}

/** Controls a queue. */
export interface IControl {
  /** What a caller can do. */
  readonly commands: Readonly<{
    /**
     * Adds a job.
     * @param job The job.
     */
    add(job: IJob): void; // now
    /** The address, such as \`http://a\`. */
    url: 'http://a' /* fixed */ | IJob;
    /** Deeper. */
    inner: {
      /** The end. */
      end: IJob;
    };
  }>;
  /** A list, which has no members of its own. */
  list: {
    /** The job. */
    job: IJob;
  }[];
}

/** The options. */
export type Options = ({
  /** The size. */
  size?: number;
});
`);
      const { symbols } = result;
      const commands = symbols['index.ts:IControl#commands'];
      expect(commands?.members).toEqual([
        'index.ts:IControl#commands#add',
        'index.ts:IControl#commands#url',
        'index.ts:IControl#commands#inner',
      ]);
      expect(symbols['index.ts:IControl#commands#add']?.kind).toBe('method');
      expect(symbols['index.ts:IControl#commands#add']?.parent).toBe('index.ts:IControl#commands');
      expect(textOf(symbols['index.ts:IControl#commands#add']?.doc)[0]).toBe('Adds a job.');
      expect(textOf(symbols['index.ts:IControl#commands#inner#end']?.doc)).toEqual(['The end.']);
      expect(textOf(symbols['index.ts:Options#size']?.doc)).toEqual(['The size.']);
      expect(symbols['index.ts:IControl#list']?.members).toBeUndefined();

      expect(commands?.type?.text).toBe(`Readonly<{
    add(job: IJob): void;
    url: 'http://a' | IJob;
    inner: {
      end: IJob;
    };
  }>`);
      expect(symbols['index.ts:IControl#list']?.type?.text).toBe('{\n    job: IJob;\n  }[]');
      // The references are still at the names.
      for (const type of [commands?.type, symbols['index.ts:IControl#list']?.type]) {
        const names = (type?.references ?? []).map(({ start, end }) =>
          type?.text.slice(start, end),
        );
        expect(names.filter((name) => name !== 'Readonly')).not.toHaveLength(0);
        expect(new Set(names.filter((name) => name !== 'Readonly'))).toEqual(new Set(['IJob']));
      }
    });

    it('gives overloads with no comment the comment of the implementation (B-007)', () => {
      const result = extract(`export function size(value: string): number;
export function size(value: number): number;
/** Returns the size of a value. */
export function size(value: string | number): number {
  return String(value).length;
}

/** A box. */
export class Box {
  put(value: string): void;
  put(value: number): void;
  /** Puts a value in the box. */
  put(value: string | number): void {
    String(value);
  }
}
`);
      expect(textOf(result.symbols['index.ts:size']?.doc)).toEqual([
        'Returns the size of a value.',
      ]);
      expect(textOf(result.symbols['index.ts:Box#put']?.doc)).toEqual(['Puts a value in the box.']);
      expect(problemsOf(result)).toEqual([]);
    });

    it('reports the comment of an implementation that no reader sees, but not an internal one (B-007)', () => {
      const result = extract(`/** From text. */
export function size(value: string): number;
export function size(value: number): number;
/** More details, which the docs do not show. */
export function size(value: string | number): number {
  return String(value).length;
}

/** From text. */
export function width(value: string): number;
export function width(value: number): number;
/**
 * For the people who change this function.
 * @internal
 */
export function width(value: string | number): number {
  return String(value).length;
}
`);
      expect(textOf(result.symbols['index.ts:size']?.doc)).toEqual(['From text.']);
      expect(problemsOf(result)).toEqual(['hidden-comment:4']);
    });

    it('shows the text of an overview tag that is on a symbol, and reports it (B-008)', () => {
      const result = extract(`/** @fileoverview The file. */

/** One. */
export const one = 1;

/**
 * @fileoverview A backend for files.
 *
 * It writes one file for each key.
 * @see one
 */
export class Backend {}

/**
 * A second backend.
 * @fileoverview With more text.
 */
export class Second {}
`);
      expect(textOf(result.symbols['index.ts:Backend']?.doc)).toEqual([
        'A backend for files.\n\nIt writes one file for each key.',
        '@see ',
      ]);
      expect(textOf(result.symbols['index.ts:Second']?.doc)).toEqual([
        'A second backend.\n\nWith more text.',
      ]);
      expect(problemsOf(result)).toEqual(['misplaced-overview:7', 'misplaced-overview:16']);
      expect(textOf(result.modules[0]?.doc)[0]).toBe('The file.');
    });

    it('keeps a comment that has the name of an overview tag in its text (B-008)', () => {
      const result = extract(`/**
 * Reads the \`@module\` tag, as in {@link two}.
 * @example
 * \`\`\`ts
 * one; // @fileoverview
 * \`\`\`
 */
export const one = 1;

/** Two. */
export const two = 2;
`);
      expect(textOf(result.symbols['index.ts:one']?.doc)[0]).toBe('Reads the @module tag, as in .');
      expect(result.symbols['index.ts:one']?.links).toHaveLength(1);
      expect(result.modules[0]?.doc).toBeUndefined();
      expect(problemsOf(result)).toEqual([]);
    });

    it('does not give the overview of a file to the first symbol of the file (B-008)', () => {
      const result = extract(`/**
 * @fileoverview
 * @summary The file.
 */
export const one = 1;
`);
      expect(result.symbols['index.ts:one']?.doc).toBeUndefined();
      expect(textOf(result.modules[0]?.doc)).toContain('@summary The file.');
      expect(problemsOf(result)).toEqual([]);
    });

    it('takes the text after a type as the summary, or as more of the description', () => {
      const { symbols } = extract(`/** @type {number} The size of a page, as in {@link ROWS}. */
export const SIZE = 5;

/**
 * @summary The rows.
 * @type {number} A page never has more.
 */
export const ROWS = 9;

/** @type {number} */
export const NONE = 1;
`);
      expect(textOf(symbols['index.ts:SIZE']?.doc)).toEqual([
        'The size of a page, as in .',
        '@type ',
      ]);
      expect(symbols['index.ts:SIZE']?.links.map((link) => link.target)).toEqual(['index.ts:ROWS']);
      expect(textOf(symbols['index.ts:ROWS']?.doc)).toEqual([
        '',
        '@summary The rows.',
        '@type ',
        '@description A page never has more.',
      ]);
      expect(textOf(symbols['index.ts:NONE']?.doc)).toEqual(['', '@type ']);
    });

    it('takes the text of @constant, without the name when the name is a label', () => {
      const { symbols } = extract(`/** @constant {number} ONE The first. */
export const ONE = 1;
/** @const {number} TWO - the second. */
export const TWO = 2;
/** @constant {3} THREE is \`3\`. */
export const THREE = 3;
/** @constant {number} FOUR */
export const FOUR = 4;
/** @enum {string} The modes. */
export const MODES = { fast: 'f' };
/** A box. */
export class Box {
  /** @member {number} size The size of the box. */
  size = 1;
}
`);
      const texts = ['ONE', 'TWO', 'THREE', 'FOUR'].map(
        (name) => textOf(symbols[`index.ts:${name}`]?.doc)[0],
      );
      expect(texts).toEqual(['The first.', 'the second.', 'THREE is 3.', '']);
      expect(textOf(symbols['index.ts:MODES']?.doc)[0]).toBe('The modes.');
      expect(textOf(symbols['index.ts:Box#size']?.doc)[0]).toBe('The size of the box.');
    });

    it('gives a field of a @typedef the text of its @property', () => {
      const { symbols } = extract(
        `/**
 * An address.
 * @typedef {object} Address
 * @property {string} city The city, see {@link main}.
 * @property {number} [zip=1] The code of the city.
 * @property {boolean} old
 * @property {object} place The place.
 * @property {number} place.x How far to the east.
 */

/** Starts. */
export function main() {}
`,
        'index.js',
      );
      const doc = (name: string): string[] => textOf(symbols[`index.js:Address#${name}`]?.doc);
      expect(doc('city')).toEqual(['The city, see .']);
      expect(symbols['index.js:Address#city']?.links.map((link) => link.target)).toEqual([
        'index.js:main',
      ]);
      expect(doc('zip')).toEqual(['The code of the city.']);
      expect(symbols['index.js:Address#old']).toMatchObject({
        modifiers: [],
        type: { text: 'boolean' },
      });
      expect(doc('old')).toEqual([]);
      expect(doc('place')).toEqual(['The place.']);
      expect(symbols['index.js:Address#place']?.members).toEqual(['index.js:Address#place#x']);
      expect(doc('place#x')).toEqual(['How far to the east.']);
    });

    it('reads the keys of a constant object when a key has a comment', () => {
      const result = extract(`/** The limits, such as {@link LIMITS.jobs}. */
export const LIMITS = Object.freeze({
  /** The most jobs. */
  jobs: 10,
  open: true,
  /** The waits. */
  delays: {
    /** The first wait. */
    first: 5,
  },
  /**
   * Makes a key.
   * @param name The name.
   */
  key(name: string): string {
    return name;
  },
} as const);

/** No key has a comment. */
export const PLAIN = { jobs: 10 };

/** The list of a function is not a constant. */
export const made = Object.keys({
  /** Not a key of a constant. */
  jobs: 10,
});

export default {
  /** The mode. */
  mode: 'fast',
};
`);
      const { symbols } = result;
      expect(symbols['index.ts:LIMITS']).toMatchObject({
        kind: 'object',
        members: ['jobs', 'open', 'delays', 'key'].map((name) => `index.ts:LIMITS.${name}`),
      });
      expect(symbols['index.ts:LIMITS']?.links[0]?.target).toBe('index.ts:LIMITS.jobs');
      expect(symbols['index.ts:LIMITS.jobs']).toMatchObject({
        kind: 'field',
        text: 'jobs',
        type: { text: 'number' },
        value: '10',
        parent: 'index.ts:LIMITS',
      });
      expect(textOf(symbols['index.ts:LIMITS.jobs']?.doc)).toEqual(['The most jobs.']);
      expect(symbols['index.ts:LIMITS.open']?.doc).toBeUndefined();
      expect(textOf(symbols['index.ts:LIMITS.delays.first']?.doc)).toEqual(['The first wait.']);
      expect(symbols['index.ts:LIMITS.key']).toMatchObject({ kind: 'method' });
      expect(symbols['index.ts:LIMITS.key']?.signatures).toHaveLength(1);
      expect(symbols['index.ts:PLAIN']?.members).toBeUndefined();
      expect(symbols['index.ts:made']?.members).toBeUndefined();
      expect(symbols['index.ts:default']?.members).toEqual(['index.ts:default.mode']);
      expect(problemsOf(result)).toEqual([]);
    });
  },
  60_000,
);
