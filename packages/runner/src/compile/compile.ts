/**
 * @fileoverview
 * @summary Compiles the source files of a run into one ES module.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, posix } from 'node:path';
import { ERROR_CODE } from '@tsdocurator/runner-protocol';
import { type Plugin, rolldown } from 'rolldown';
import { RunnerError } from '../runner.error.ts';
import { LANGUAGES, PREFIX } from './compile.const.ts';
import { ExampleImportError } from './compile.error.ts';
import { isNodeModule } from './compile.io.ts';
import type { ICompileOptions } from './compile.types.ts';
import { diagnosticsOf, mapPath } from './compile.utils.ts';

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
          throw new ExampleImportError(`The run has no file "${source}".`);
        }
        return PREFIX + found;
      }
      if (options.platform === 'node' && isNodeModule(source)) {
        return { id: source.startsWith('node:') ? source : `node:${source}`, external: true };
      }
      // The bundler reads files with the rights of the server. So only a package name goes on.
      if (!/^(?:@[\w.-]+\/)?[\w-][\w.-]*(?:\/[\w.@-]+)*$/.test(source) || source.includes('..')) {
        throw new ExampleImportError(
          `An example cannot import "${source}". It can import its own files and packages.`,
        );
      }
      for (const folder of folders) {
        const found = await this.resolve(source, join(folder, 'example.js'), { skipSelf: true });
        if (found !== null) {
          return found;
        }
      }
      throw new ExampleImportError(`The server does not have the package "${source}".`);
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
