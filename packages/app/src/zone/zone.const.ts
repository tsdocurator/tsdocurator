/**
 * @fileoverview
 * @summary The constants of the generated zone.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The folder of the generated code, relative to the project.
 * @type {string}
 * @public
 */
export const CODE_FOLDER = 'src/tsdocurator/generated';

/**
 * @summary The folder of the generated data, relative to the project.
 * @type {string}
 * @public
 */
export const DATA_FOLDER = 'public/tsdocurator-data';

/** The file with the hashes, in the folder of the code. */
export const MANIFEST = 'manifest.json';

/** The names of the files of the code. */
export const CODE_FILES: readonly string[] = Object.freeze([
  'client.js',
  'client.d.ts',
  'routes.js',
  'routes.d.ts',
]);

/** The first line of every file of the zone. */
export const HEADER =
  '/* tsdocurator made this file, and each build writes it again. Do not change it: a build stops when it finds a change. */\n';

/**
 * @summary The types of `routes.js`.
 * @type {string}
 */
export const ROUTES_TYPES = `/** One version of the docs. */
export interface IDocsVersion {
  /** The folder of the version, which is the first part of the path of a page. */
  readonly folder: string;
  /** The version of the code. */
  readonly version: string;
  /** \`release\`, \`prerelease\`, or \`channel\` for a folder that each build of a channel replaces. */
  readonly kind: 'release' | 'prerelease' | 'channel';
  /** The date of the version, \`YYYY-MM-DD\`. */
  readonly date?: string;
  /** The languages, the source language first. */
  readonly locales: readonly string[];
  /** The pages. The path of a page in the app is \`<folder>/<locale>/<page>\`. */
  readonly pages: readonly string[];
}

/** The folder of the newest release. */
export declare const latest: string;

/** The versions of the docs, in the order of the menu: the newest first, and the channels. */
export declare const versions: readonly IDocsVersion[];
`;
