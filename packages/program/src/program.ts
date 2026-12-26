/**
 * @fileoverview
 * @summary Makes the TypeScript program of one project and collects its compile errors.
 * @description
 * This is step 2 and step 3 of the pipeline (section 5 of `docs/ARCHITECTURE.md`): read
 * the `tsconfig.json` (or `jsconfig.json`) of the project with its own TypeScript, make
 * one program, and collect the errors that a build would report. Nothing is emitted, and
 * the config is used as it is.
 *
 * @example
 * Make a program and check it
 * ```ts
 * const { ts } = loadTypeScript({ from: projectDir });
 * const { program, diagnostics } = createProjectProgram(ts, join(projectDir, 'tsconfig.json'));
 * diagnostics.length === 0; // a clean project
 * ```
 * @author MathAid
 */

import { dirname, resolve } from 'node:path';

import type { ICompilerLayout, IProgramDiagnostic } from '@tsdocurator/core/model';
import type * as TS from 'typescript';

/**
 * @summary The program of one project and its compile errors.
 * @public
 */
export interface IProjectProgram {
  /** The program. */
  readonly program: TS.Program;
  /** The folder of the project config, as an absolute path. */
  readonly projectDir: string;
  /** The errors of the config and of the type check. Empty for a clean project. */
  readonly diagnostics: readonly IProgramDiagnostic[];
  /** The source and output folders of the config, relative to the project folder. */
  readonly layout: ICompilerLayout;
}

/**
 * @summary Reads the source and output folders of the compiler options.
 * @param {TS.CompilerOptions} options The compiler options.
 * @param {string} projectDir The folder of the project config.
 * @returns {ICompilerLayout} Each folder that the options set, relative to the project folder.
 */
function layoutOf(options: TS.CompilerOptions, projectDir: string): ICompilerLayout {
  const root = `${projectDir.replace(/\\/g, '/')}/`;
  const local = (path: string | undefined): string | undefined => {
    if (path === undefined) {
      return undefined;
    }
    const normal = path.replace(/\\/g, '/').replace(/\/$/, '');
    return normal === root.slice(0, -1)
      ? ''
      : normal.startsWith(root)
        ? normal.slice(root.length)
        : normal;
  };
  const rootDir = local(options.rootDir);
  const outDir = local(options.outDir);
  const declarationDir = local(options.declarationDir);
  return {
    ...(rootDir === undefined ? {} : { rootDir }),
    ...(outDir === undefined ? {} : { outDir }),
    ...(declarationDir === undefined ? {} : { declarationDir }),
  };
}

/**
 * @summary Turns compiler diagnostics into model diagnostics. Only errors count.
 * @param {typeof TS} ts The TypeScript module.
 * @param {string} projectDir The folder of the project config.
 * @param {readonly TS.Diagnostic[]} diagnostics The compiler diagnostics.
 * @returns {IProgramDiagnostic[]} The errors, with a place relative to the project folder.
 */
function toModel(
  ts: typeof TS,
  projectDir: string,
  diagnostics: readonly TS.Diagnostic[],
): IProgramDiagnostic[] {
  const root = `${projectDir.replace(/\\/g, '/')}/`;
  return diagnostics
    .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error)
    .map((diagnostic) => {
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
      if (diagnostic.file === undefined || diagnostic.start === undefined) {
        return { code: diagnostic.code, message };
      }
      const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
      const file = diagnostic.file.fileName.replace(/\\/g, '/');
      return {
        code: diagnostic.code,
        message,
        source: {
          file: file.startsWith(root) ? file.slice(root.length) : file,
          line: line + 1,
          column: character + 1,
        },
      };
    });
}

/**
 * @summary Makes the program of one project and collects its compile errors.
 *
 * @description
 * The function reads the config file with the `ts` module of the project, including its
 * `extends` chain, and makes a program with the files, options and project references of
 * the config. Then it collects the errors of the config and of the type check, as a build
 * of the project reports them (`getPreEmitDiagnostics`). It emits nothing.
 *
 * An empty `diagnostics` list means the project is clean and the extractor can read it.
 *
 * @example
 * Example 1: A clean library
 * ```ts
 * createProjectProgram(ts, '/repo/packages/core/tsconfig.json').diagnostics; // []
 * ```
 *
 * @example
 * Example 2: A project with an error
 * ```ts
 * createProjectProgram(ts, configPath).diagnostics[0];
 * // { code: 2322, message: "Type 'string' is not assignable to type 'number'.", source: { file: 'src/index.ts', line: 4, column: 9 } }
 * ```
 *
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {string} configPath The path of the `tsconfig.json` or `jsconfig.json` file.
 * @returns {IProjectProgram} The program, the project folder and the errors.
 *
 * @public
 */
export function createProjectProgram(ts: typeof TS, configPath: string): IProjectProgram {
  const path = resolve(configPath);
  const projectDir = dirname(path);
  const unrecoverable: TS.Diagnostic[] = [];
  const parsed = ts.getParsedCommandLineOfConfigFile(
    path,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
        unrecoverable.push(diagnostic);
      },
    },
  );
  if (parsed === undefined) {
    const program = ts.createProgram({ rootNames: [], options: {} });
    return { program, projectDir, diagnostics: toModel(ts, projectDir, unrecoverable), layout: {} };
  }
  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: parsed.options,
    ...(parsed.projectReferences === undefined
      ? {}
      : { projectReferences: parsed.projectReferences }),
    configFileParsingDiagnostics: parsed.errors,
  });
  // The pre-emit diagnostics include the config diagnostics given above.
  const diagnostics = ts.getPreEmitDiagnostics(program);
  return {
    program,
    projectDir,
    diagnostics: toModel(ts, projectDir, diagnostics),
    layout: layoutOf(parsed.options, projectDir),
  };
}
