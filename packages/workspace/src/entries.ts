/**
 * @fileoverview
 * @summary Turns the `exports` map of a package into entry points, each mapped back to a source file (R-55).
 * @description
 * An `exports` target usually names a built file, such as `./dist/collections/index.js`.
 * The module tree needs the source file, such as `src/collections/index.ts`. This file
 * reads the `exports` map (or `main`, `module` and `types`), picks the targets of each
 * subpath in a preferred order of conditions, and maps each target back to a source file:
 *
 * ```text
 *   ./dist/collections/index.js
 *     --remove the extension-->            dist/collections/index
 *     --replace outDir with rootDir-->     src/collections/index
 *     --try .ts .tsx .mts .cts .js ...-->  src/collections/index.ts   (a file of the project)
 * ```
 *
 * When `rootDir` is not set, the source root is the folder that all source files share,
 * as in TypeScript. A wildcard subpath, such as `./utils/*`, gives one entry point for each
 * source file that its pattern matches.
 *
 * @example
 * Find the entry points of a project
 * ```ts
 * const { entries, diagnostics } = resolveEntryPoints('@fx/lib', manifest, files, { rootDir: 'src', outDir: 'dist' });
 * entries.map((entry) => [entry.importPath, entry.file]);
 * // [['@fx/lib', 'src/index.ts'], ['@fx/lib/collections', 'src/collections/index.ts']]
 * ```
 * @author MathAid
 */

import type {
  ICompilerLayout,
  IPackageManifest,
  IWorkspaceDiagnostic,
  TJsonValue,
} from '@tsdocurator/core/model';

/**
 * @summary One entry point: a subpath of the package and the source file it maps to.
 * @public
 */
export interface IEntryPoint {
  /** The subpath as `exports` writes it, for example `.` or `./collections`. */
  readonly subpath: string;
  /** The import path that users write, for example `@fx/lib/collections`. */
  readonly importPath: string;
  /** The source file, relative to the project folder. */
  readonly file: string;
  /** The `exports` target that mapped to the file. */
  readonly target: string;
}

/**
 * @summary The result of {@linkcode resolveEntryPoints}.
 * @public
 */
export interface IEntryResult {
  /** The entry points, in the order of the `exports` map. */
  readonly entries: readonly IEntryPoint[];
  /** One `unmapped-entry` problem for each subpath that maps to no source file. */
  readonly diagnostics: readonly IWorkspaceDiagnostic[];
}

/**
 * @summary The conditions in the order that the mapping tries them, before the other conditions.
 * @description
 * `development` and `source` come first, because they usually name the source file
 * itself. The other conditions name built files that the mapping turns back into source.
 * @type {readonly string[]}
 * @public
 */
export const DEFAULT_CONDITIONS: readonly string[] = [
  'development',
  'source',
  'types',
  'import',
  'module',
  'node',
  'default',
  'require',
  'browser',
];

/**
 * @summary The extensions of source files, in the order that the mapping tries them.
 * @type {readonly string[]}
 */
const SOURCE_EXTENSIONS: readonly string[] = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
];

/**
 * @summary The pattern of the extension of a built or source file, including `.d.ts`.
 * @type {RegExp}
 */
const EXTENSION = /(?:\.d)?\.[cm]?[jt]sx?$/;

/**
 * @summary A placeholder for the `*` of a wildcard target while it is mapped.
 * @type {string}
 */
const STAR = '\u0000';

/**
 * @summary Lists the targets of an `exports` value, in the preferred order of conditions.
 * @description
 * A string is one target. An array gives its targets in order. An object gives the
 * targets of its preferred conditions first, then of its other conditions in the written
 * order. `null` gives no target.
 * @param {TJsonValue | undefined} value The value of one subpath.
 * @param {readonly string[]} conditions The preferred conditions.
 * @returns {string[]} The targets.
 */
function targetsOf(value: TJsonValue | undefined, conditions: readonly string[]): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item: TJsonValue) => targetsOf(item, conditions));
  }
  if (value === null || value === undefined || typeof value !== 'object') {
    return [];
  }
  const record = value as Readonly<Record<string, TJsonValue>>;
  const keys = Object.keys(record);
  const ordered = [
    ...conditions.filter((condition) => keys.includes(condition)),
    ...keys.filter((key) => !conditions.includes(key)),
  ];
  return ordered.flatMap((key) => targetsOf(record[key], conditions));
}

/**
 * @summary Returns the subpaths of a manifest and their values.
 * @description
 * A string or array `exports` is the value of `.`. An object whose keys do not start with
 * `.` is a set of conditions for `.`. With no `exports`, `types`, `module` and `main` give
 * the targets of `.`. With none of them, the package has no entry point.
 * @param {IPackageManifest} manifest The manifest.
 * @returns {Array<[string, TJsonValue]>} The subpaths and their values.
 */
function subpathsOf(manifest: IPackageManifest): Array<[string, TJsonValue]> {
  const exports = manifest.exports;
  if (exports === undefined) {
    const fields = [manifest.types, manifest.module, manifest.main].filter(
      (field): field is string => field !== undefined,
    );
    return fields.length === 0 ? [] : [['.', fields]];
  }
  if (
    typeof exports === 'string' ||
    Array.isArray(exports) ||
    exports === null ||
    typeof exports !== 'object'
  ) {
    return [['.', exports]];
  }
  const record = exports as Readonly<Record<string, TJsonValue>>;
  const keys = Object.keys(record);
  if (!keys.every((key) => key.startsWith('.'))) {
    return [['.', exports]];
  }
  return keys.map((key) => [key, record[key] as TJsonValue]);
}

/**
 * @summary Returns the folder that all files share, as TypeScript computes a default `rootDir`.
 * @param {readonly string[]} files The files, relative to the project folder.
 * @returns {string} The shared folder, or `''`.
 */
function sharedFolder(files: readonly string[]): string {
  const folders = files.map((file) => file.split('/').slice(0, -1));
  const first = folders[0] ?? [];
  let length = first.length;
  for (const folder of folders) {
    let index = 0;
    while (index < length && folder[index] === first[index]) {
      index += 1;
    }
    length = index;
  }
  return first.slice(0, length).join('/');
}

/**
 * @summary Returns the source paths, with no extension, that a target can map to.
 * @param {string} target The target with `./` removed.
 * @param {ICompilerLayout} layout The folders of the config, relative to the project folder.
 * @param {string} sourceRoot The folder of the source files.
 * @returns {string[]} The candidate paths.
 */
function candidateBases(target: string, layout: ICompilerLayout, sourceRoot: string): string[] {
  const base = target.replace(EXTENSION, '');
  const bases = [base];
  for (const out of [layout.declarationDir, layout.outDir]) {
    if (out !== undefined && out !== '' && base.startsWith(`${out}/`)) {
      const rest = base.slice(out.length + 1);
      bases.push(sourceRoot === '' ? rest : `${sourceRoot}/${rest}`);
    }
  }
  return [...new Set(bases.flatMap((path) => [path, `${path}/index`]))];
}

/**
 * @summary Turns the `exports` map of a package into entry points mapped to source files.
 *
 * @description
 * For each subpath of `exports` (or of `types`, `module` and `main`), the function lists
 * the targets in the order of `conditions`, and maps each target to a file of `files`:
 * the target itself, or the target with its output folder replaced by the source folder,
 * with each source extension. The first target that maps gives the entry point. A
 * wildcard subpath gives one entry point for each file that its pattern matches. Subpaths
 * that end with `.json`, `null` targets, and wildcard targets with no code extension
 * (asset folders such as `./fixtures/*`) that match nothing are skipped. A subpath that maps to no file
 * gets an `unmapped-entry` problem with the targets that were tried.
 *
 * @example
 * Example 1: Built targets and a source root
 * ```ts
 * resolveEntryPoints('@fx/a', { exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' } } },
 *   ['src/index.ts'], { rootDir: 'src', outDir: 'dist' }).entries[0]?.file; // 'src/index.ts'
 * ```
 *
 * @example
 * Example 2: A wildcard subpath
 * ```ts
 * resolveEntryPoints('@fx/a', { exports: { './utils/*': './dist/utils/*.js' } },
 *   ['src/utils/clamp.ts', 'src/utils/range.ts'], { outDir: 'dist' }).entries.map((entry) => entry.importPath);
 * // ['@fx/a/utils/clamp', '@fx/a/utils/range']
 * ```
 *
 * @param {string} name The package name.
 * @param {IPackageManifest} manifest The manifest of the package.
 * @param {readonly string[]} files The source files of the project, relative to its folder.
 * @param {ICompilerLayout} layout The folders of the config, relative to the project folder.
 * @param {readonly string[]} [conditions=DEFAULT_CONDITIONS] The preferred conditions.
 * @returns {IEntryResult} The entry points and the problems.
 *
 * @public
 */
export function resolveEntryPoints(
  name: string,
  manifest: IPackageManifest,
  files: readonly string[],
  layout: ICompilerLayout,
  conditions: readonly string[] = DEFAULT_CONDITIONS,
): IEntryResult {
  const fileSet = new Set(files);
  const sourceRoot = layout.rootDir ?? sharedFolder(files);
  const entries: IEntryPoint[] = [];
  const diagnostics: IWorkspaceDiagnostic[] = [];
  const importPath = (subpath: string): string =>
    subpath === '.' ? name : `${name}/${subpath.replace(/^\.\//, '')}`;

  for (const [subpath, value] of subpathsOf(manifest)) {
    if (subpath.endsWith('.json')) {
      continue;
    }
    const targets = targetsOf(value, conditions).map((target) => target.replace(/^\.\//, ''));
    if (subpath.includes('*')) {
      const found = new Map<string, IEntryPoint>();
      for (const target of targets.filter((item) => item.includes('*'))) {
        for (const base of candidateBases(target.replace('*', STAR), layout, sourceRoot)) {
          const escaped = base.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(STAR, '(.+)');
          const pattern = new RegExp(
            `^${escaped}(?:${SOURCE_EXTENSIONS.map((ext) => ext.replace('.', '\\.')).join('|')})$`,
          );
          for (const file of files) {
            const match = pattern.exec(file);
            const sub = match === null ? undefined : subpath.replace('*', match[1] as string);
            if (sub !== undefined && !found.has(sub)) {
              found.set(sub, {
                subpath: sub,
                importPath: importPath(sub),
                file,
                target: `./${target}`,
              });
            }
          }
        }
      }
      // A wildcard target with no code extension, such as `./fixtures/*`, usually names
      // assets (JSON, CSS). When it matches no source file, it is not reported.
      const code = targets.some((target) => /\*(?:\.d)?\.[cm]?[jt]sx?$/.test(target));
      if (found.size === 0 && code) {
        diagnostics.push(unmapped(name, subpath, targets));
      }
      entries.push(...[...found.values()].sort((a, b) => a.subpath.localeCompare(b.subpath)));
      continue;
    }
    let mapped: IEntryPoint | undefined;
    for (const target of targets) {
      const file = fileSet.has(target)
        ? target
        : candidateBases(target, layout, sourceRoot)
            .flatMap((base) => SOURCE_EXTENSIONS.map((ext) => `${base}${ext}`))
            .find((candidate) => fileSet.has(candidate));
      if (file !== undefined) {
        mapped = { subpath, importPath: importPath(subpath), file, target: `./${target}` };
        break;
      }
    }
    if (mapped === undefined) {
      if (targets.length > 0) {
        diagnostics.push(unmapped(name, subpath, targets));
      }
    } else {
      entries.push(mapped);
    }
  }
  return { entries, diagnostics };
}

/**
 * @summary Makes the `unmapped-entry` problem of one subpath.
 * @param {string} name The package name.
 * @param {string} subpath The subpath.
 * @param {readonly string[]} targets The targets that were tried.
 * @returns {IWorkspaceDiagnostic} The problem.
 */
function unmapped(name: string, subpath: string, targets: readonly string[]): IWorkspaceDiagnostic {
  return {
    code: 'unmapped-entry',
    severity: 'warning',
    message: `The entry point "${subpath}" maps to no source file. Tried: ${targets.map((target) => `./${target}`).join(', ')}. Set "rootDir" and "outDir" in the tsconfig.json, or add a "development" condition that points at the source file.`,
    project: name,
  };
}
