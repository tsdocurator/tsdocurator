/**
 * @fileoverview
 * @summary Compiles the source files of a run into one ES module.
 * @description
 * The files of a run stay in memory: a plugin of rolldown gives them to the bundler. Every
 * package goes into the module, so the program needs no `node_modules` and no right to read
 * other files.
 *
 * ```text
 *   import './lib/queue'      another file of the run
 *   import '@webkrnl/core'    a package of the workspace, from its source
 *   import 'react'            a package of the environment, else of the workspace
 *   import 'node:fs'          stays an import, only for a server runtime
 *   import '/etc/passwd'      refused: the bundler would read the file for the program
 * ```
 * @author MathAid
 */

import { isBuiltin } from 'node:module';
import { join, posix } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

import { ERROR_CODE, type IDiagnostic, type ISourceFile } from '@tsdocurator/runner-protocol';
import { rolldown, type Plugin } from 'rolldown';

import { RunnerError } from './error.ts';

/**
 * @summary The languages that the compiler reads, by file extension.
 * @type {readonly string[]}
 * @public
 */
export const LANGUAGES: readonly string[] = ['ts', 'tsx', 'mts', 'js', 'jsx', 'mjs'];

/**
 * @summary The start of the module ids of the files of a run. No file on a disk has such a path, and an example cannot import one.
 * @description The usual `\\0` of a virtual module would leave the files out of the source map.
 * @type {string}
 */
const PREFIX = 'tsdocurator-run:/';

/**
 * @summary The start of the names of the files of a run in a stack trace. The output has the names without it.
 * @type {string}
 * @public
 */
export const EXAMPLE_SCHEME = 'example:/';

/**
 * @summary Where the packages of a run come from.
 * @public
 */
export interface IPackageSources {
  /** The source file of each import path of the workspace, for example `@webkrnl/core/testing`. */
  readonly entries: ReadonlyMap<string, string>;
  /** The folders to look for other packages in, in order. Each one is the start of the search for `node_modules`. */
  readonly folders: readonly string[];
}

/**
 * @summary The options of {@linkcode compile}.
 * @public
 */
export interface ICompileOptions {
  /** The source files. */
  readonly files: readonly ISourceFile[];
  /** The name of the first file. */
  readonly entry: string;
  /** `browser` for a page, else `node`. */
  readonly platform: 'node' | 'browser';
  /** Where the packages come from. */
  readonly packages: IPackageSources;
}

/**
 * @summary A problem of the bundler. Only the parts that this file reads.
 */
interface IBundleLog {
  /** The text. */
  readonly message?: string;
  /** The module. */
  readonly id?: string;
  /** The position. */
  readonly loc?: IBundleLocation;
}

/**
 * @summary The position of a problem of the bundler.
 */
interface IBundleLocation {
  /** The module. */
  readonly file?: string;
  /** The line, from 1. */
  readonly line: number;
  /** The column, from 0. */
  readonly column: number;
}

/**
 * @summary Returns the problems of a failed bundle, with the names of the files of the run.
 * @param {unknown} error The error of the bundler.
 * @returns {IDiagnostic[]} The problems.
 */
function diagnosticsOf(error: unknown): IDiagnostic[] {
  const list = (error as { /** The problems. */ readonly errors?: readonly IBundleLog[] }).errors;
  return (list ?? [error as IBundleLog]).map((log) => {
    // The first line is the problem. A picture of the source follows, which the page has already.
    const text = stripVTControlCharacters(log.message ?? String(error)).replaceAll(PREFIX, '');
    const message = (text.split('\n')[0] ?? text).replace(/^\[[A-Z_]+\] /, '').trim();
    const id = log.loc?.file ?? log.id;
    return {
      message,
      ...(id?.startsWith(PREFIX) === true ? { file: id.slice(PREFIX.length) } : {}),
      ...(log.loc === undefined ? {} : { line: log.loc.line, column: log.loc.column + 1 }),
    };
  });
}

/**
 * @summary Makes the plugin that gives the files of a run and finds the packages.
 * @param {ICompileOptions} options The options of the compile.
 * @returns {Plugin} The plugin.
 */
function runFiles(options: ICompileOptions): Plugin {
  const files = new Map(options.files.map((file) => [file.name, file.code]));
  const { entries, folders } = options.packages;
  const findFile = (path: string): string | undefined => {
    const bare = path.replace(/\.(?:js|jsx|mjs)$/, '');
    return [
      path,
      ...LANGUAGES.flatMap((name) => [`${bare}.${name}`, `${path}/index.${name}`]),
    ].find((name) => files.has(name));
  };
  return {
    name: 'tsdocurator-runner',
    async resolveId(source, importer) {
      const local = entries.get(source);
      if (local !== undefined) {
        return local;
      }
      if (importer === undefined) {
        return source;
      }
      if (!importer.startsWith(PREFIX)) {
        // A file of a package: the bundler finds its imports.
        return null;
      }
      if (/^\.\.?(?:\/|$)/.test(source)) {
        const folder = posix.dirname(importer.slice(PREFIX.length));
        const found = findFile(posix.join(folder, source));
        if (found === undefined) {
          throw new Error(`The run has no file "${source}".`);
        }
        return PREFIX + found;
      }
      if (options.platform === 'node' && isBuiltin(source)) {
        return { id: source.startsWith('node:') ? source : `node:${source}`, external: true };
      }
      // The bundler reads files with the rights of the server. So only a package name goes on.
      if (!/^(?:@[\w.-]+\/)?[\w-][\w.-]*(?:\/[\w.@-]+)*$/.test(source) || source.includes('..')) {
        throw new Error(
          `An example cannot import "${source}". It can import its own files and packages.`,
        );
      }
      for (const folder of folders) {
        const found = await this.resolve(source, join(folder, 'example.js'), { skipSelf: true });
        if (found !== null) {
          return found;
        }
      }
      throw new Error(`The server does not have the package "${source}".`);
    },
    load(id) {
      if (!id.startsWith(PREFIX)) {
        return null;
      }
      const name = id.slice(PREFIX.length);
      const type = name.slice(name.lastIndexOf('.') + 1).replace(/^m/, '');
      return { code: files.get(name) ?? '', moduleType: type as 'ts' | 'tsx' | 'js' | 'jsx' };
    },
  };
}

/**
 * @summary Returns the name of a source file for stack traces, with no path of the server.
 * @param {string} path The path in the source map.
 * @returns {string} The name of a file of the run, or `package:/` and the last three parts of the path.
 */
function mapPath(path: string): string {
  const parts = path.split(/[\\/]/);
  const at = parts.indexOf(PREFIX.slice(0, -1));
  return at === -1
    ? `package:/${parts.slice(-3).join('/')}`
    : EXAMPLE_SCHEME + parts.slice(at + 1).join('/');
}

/**
 * @summary Compiles the files of a run into one ES module.
 *
 * @description
 * The compiler removes the types and does not check them. The program can use top-level
 * `await`. For the platform `browser`, the module has no imports. For `node`, it imports only
 * the modules of Node.js.
 *
 * @example
 * Example 1: One file
 * ```ts
 * await compile({
 *   files: [{ name: 'main.ts', code: 'const n: number = 1; console.log(n);' }],
 *   entry: 'main.ts',
 *   platform: 'node',
 *   packages: { entries: new Map(), folders: [] },
 * });
 * ```
 *
 * @example
 * Example 2: The problems of a file that does not compile
 * ```ts
 * try {
 *   await compile(options);
 * } catch (error) {
 *   if (error instanceof RunnerError) console.log(error.data?.diagnostics);
 * }
 * ```
 *
 * @param {ICompileOptions} options The files, the entry and the packages.
 * @returns {Promise<string>} The code of the module.
 *
 * @throws {RunnerError} `COMPILE_FAILED` with the problems.
 *
 * @public
 */
export async function compile(options: ICompileOptions): Promise<string> {
  try {
    const bundle = await rolldown({
      input: PREFIX + options.entry,
      platform: options.platform,
      plugins: [runFiles(options)],
      // The config of the server must not change the example.
      tsconfig: false,
      transform: { define: { 'process.env.NODE_ENV': '"production"' } },
      logLevel: 'silent',
    });
    try {
      const { output } = await bundle.generate({
        format: 'esm',
        codeSplitting: false,
        // A stack trace names the file and the line of the reader, not of the bundle.
        ...(options.platform === 'node'
          ? { sourcemap: 'inline', sourcemapExcludeSources: true, sourcemapPathTransform: mapPath }
          : {}),
      });
      return output[0].code;
    } finally {
      await bundle.close();
    }
  } catch (error) {
    throw new RunnerError(ERROR_CODE.COMPILE_FAILED, 'The example does not compile.', {
      diagnostics: diagnosticsOf(error),
    });
  }
}
