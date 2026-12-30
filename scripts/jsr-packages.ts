/**
 * @fileoverview
 * @summary Writes the packages in the form that JSR takes, from the same build that npm gets.
 * @description
 * ```text
 *   packages/<name>/dist  (pnpm build)
 *          |
 *          v
 *   stageForJsr() --> <folder>/<name>/dist, README.md, deno.json --> deno publish --> JSR
 *                                                                          |
 *          +---------------------------------------------------------------+
 *          v
 *   npm.jsr.io makes an npm package from it: @jsr/tsdocurator__<name>
 * ```
 *
 * JSR takes TypeScript or JavaScript. The source of `theme` and `site` imports the canary build of
 * WebKrnl, which no registry has (A-36). So JSR gets the build, which has a copy of WebKrnl. These
 * things are different from npm:
 *
 * - **The types.** Each JavaScript file names its declaration file in a `@ts-self-types` comment.
 * - **The dependencies.** JSR finds them in the imports, and not in a manifest. A package that the
 *   code finds only by its name on the disk needs an import too ({@linkcode HIDDEN_IMPORTS}).
 * - **The entry points.** JSR reads only the files that an entry point reaches. So the command and
 *   the worker are entry points there ({@linkcode EXTRA_ENTRIES}).
 * - **The code that is only data.** Deno changes the imports of every code file, also of the scripts for
 *   the browser and of the templates. So these files get a second ending ({@linkcode DATA_FOLDERS}).
 * - **No commands.** An npm package of JSR has no `bin`.
 * @author MathAid
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { BROWSER_COPY } from '../packages/site/src/vendor/index.ts';
import { DATA_ENDING } from '../packages/workspace/src/data-file/index.ts';
import { ROOT, type IManifest, type IWorkspacePackage } from './workspace-packages.ts';

/** The address of the repository, for the links of a README. */
const REPOSITORY = 'https://github.com/tsdocurator/tsdocurator';

/** The comment that names the declaration file of a JavaScript file. */
const SELF_TYPES = '@ts-self-types';

/**
 * The files that the code opens by their path, and that import other packages. JSR corrects the
 * imports of a file only when an entry point reaches it.
 */
export const EXTRA_ENTRIES: Readonly<Record<string, Readonly<Record<string, string>>>> =
  Object.freeze({
    program: Object.freeze({ './worker': './dist/pool/pool.worker.js' }),
  });

/**
 * The ranges that are different on JSR. It has no peer dependencies, so it installs the newest version
 * of the range. TypeScript 7 has no compiler API, and the types of the packages name it.
 */
const JSR_RANGES: Readonly<Record<string, string>> = Object.freeze({ typescript: '^6.0.0' });

/**
 * The packages that no file imports, but that a user must have. The code finds them by their name
 * on the disk, or they have the types of another package. An `import` type at the end of a
 * declaration file tells JSR about them, and nothing runs.
 */
export const HIDDEN_IMPORTS: Readonly<
  Record<
    string,
    {
      /** The declaration file that gets the types. An entry point must reach it. */
      readonly file: string;
      /** The modules. */
      readonly modules: readonly string[];
    }
  >
> = Object.freeze({
  resources: {
    file: 'dist/index.d.ts',
    modules: ['@shikijs/langs/json', '@types/markdown-it'],
  },
  theme: {
    file: 'dist/index.d.ts',
    modules: [
      '@fontsource/instrument-serif',
      '@fontsource/wire-one',
      '@fontsource-variable/jetbrains-mono',
      '@jetbrains/icons',
    ],
  },
});

/**
 * The folders with code files that the package reads as text, and never runs. A file that an entry point
 * reaches keeps its name. The code of the package finds both names (`dataFilePath` of
 * `@tsdocurator/workspace`).
 */
export const DATA_FOLDERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  app: Object.freeze(['assets', 'templates']),
  site: Object.freeze(['assets', `dist/${BROWSER_COPY}`]),
});

/**
 * @summary The fields of a manifest that only this script and the package check read.
 */
export interface IPublishManifest extends IManifest {
  /** The files of the package. */
  readonly files: readonly string[];
  /** The fields that pnpm puts in the published manifest. */
  readonly publishConfig: {
    /** The programs: the file of each command. */
    readonly bin?: Readonly<Record<string, string>>;
    /** The entry points: a file, or the files for the types and for the code. */
    readonly exports: Readonly<
      Record<
        string,
        | string
        | {
            /** The declaration file. */
            readonly types: string;
            /** The JavaScript file. */
            readonly import: string;
          }
      >
    >;
  };
}

/**
 * @summary The config that JSR reads for a package.
 */
export interface IJsrConfig {
  /** The name, with the scope. */
  readonly name: string;
  /** The version. */
  readonly version: string;
  /** The license, as an SPDX name. */
  readonly license: string;
  /** The JavaScript file of each entry point. */
  readonly exports: Readonly<Record<string, string>>;
  /** The address of each package that the code imports. */
  readonly imports: Readonly<Record<string, string>>;
}

/**
 * @summary Writes the config of a package for JSR.
 *
 * @example
 * Example 1: A package with a command
 * ```ts
 * jsrConfig('cli', manifest).exports; // { '.': './dist/index.js', './bin': './dist/bin/bin.js' }
 * ```
 *
 * @example
 * Example 2: The dependencies
 * ```ts
 * jsrConfig('cli', manifest).imports['@tsdocurator/core']; // 'jsr:@tsdocurator/core@^0.1.0'
 * ```
 *
 * @param {string} folder The name of the folder of the package.
 * @param {IPublishManifest} manifest The `package.json`.
 * @returns {IJsrConfig} The config.
 */
export function jsrConfig(folder: string, manifest: IPublishManifest): IJsrConfig {
  const { bin = {}, exports } = manifest.publishConfig;
  const imports: Record<string, string> = {};
  for (const [name, range] of Object.entries({
    ...manifest.peerDependencies,
    ...manifest.dependencies,
    ...(manifest.peerDependencies?.typescript === undefined ? {} : JSR_RANGES),
  })) {
    if (range.startsWith('workspace:')) {
      imports[name] = `jsr:${name}@^${manifest.version}`;
    } else {
      imports[name] = `npm:${name}@${range}`;
      // The address of a file in the package needs the first slash.
      imports[`${name}/`] = `npm:/${name}@${range}/`;
    }
  }
  return {
    name: manifest.name,
    version: manifest.version,
    license: manifest.license ?? 'UNLICENSED',
    exports: {
      ...Object.fromEntries(
        Object.entries(exports).flatMap(([path, target]) =>
          typeof target === 'string' ? [] : [[path, target.import]],
        ),
      ),
      ...Object.fromEntries(Object.values(bin).map((file) => ['./bin', file])),
      ...EXTRA_ENTRIES[folder],
    },
    imports,
  };
}

/**
 * @summary Makes the links of a README work outside the repository. npm does this itself, and JSR does not.
 * @param {string} text The README.
 * @param {string} folder The name of the folder of the package.
 * @param {string} version The version, for the tag in the address.
 * @returns {string} The README with full addresses.
 */
export function absoluteLinks(text: string, folder: string, version: string): string {
  const base = `${REPOSITORY}/blob/v${version}/packages/${folder}/`;
  return text.replace(
    /\]\((?![a-z][\w+.-]*:|#|\/)([^)\s]+)/gi,
    (_all, path: string) => `](${new URL(path, base).href}`,
  );
}

/**
 * @summary Adds the comment that names the declaration file to a JavaScript file.
 * @param {string} text The JavaScript.
 * @param {string} types The name of the declaration file, beside the JavaScript file.
 * @returns {string} The JavaScript with the comment. It goes after a `#!` line.
 */
export function withSelfTypes(text: string, types: string): string {
  if (text.includes(SELF_TYPES)) {
    return text;
  }
  const line = `/* ${SELF_TYPES}="./${types}" */\n`;
  const start = text.startsWith('#!') ? text.indexOf('\n') + 1 : 0;
  return `${text.slice(0, start)}${line}${text.slice(start)}`;
}

/**
 * @summary Gives the code files that are only data a second ending, so that Deno leaves them as they are.
 * @param {string} dir The folder of the staged package.
 * @param {readonly string[]} folders The folders with such files, in the package.
 * @param {ReadonlySet<string>} reached The files that an entry point reaches. They keep their names.
 * @returns {void}
 */
function hideData(dir: string, folders: readonly string[], reached: ReadonlySet<string>): void {
  for (const folder of folders) {
    for (const name of readdirSync(join(dir, folder), { recursive: true, encoding: 'utf8' })) {
      const file = join(dir, folder, name);
      if (CODE_FILE.test(name) && !reached.has(file) && statSync(file).isFile()) {
        renameSync(file, `${file}${DATA_ENDING}`);
      }
    }
  }
}

/**
 * @summary Writes the packages into a folder, as one Deno workspace that `deno publish` takes.
 *
 * @description
 * The function reads the `dist` folders, so build the packages first. It changes nothing in the
 * repository.
 *
 * @param {string} out The folder. It must be outside the repository, and empty.
 * @param {readonly IWorkspacePackage[]} packages The packages.
 * @returns {void}
 * @throws {Error} When a package is not built.
 */
export function stageForJsr(out: string, packages: readonly IWorkspacePackage[]): void {
  for (const { folder, dir } of packages) {
    const manifest = JSON.parse(
      readFileSync(join(dir, 'package.json'), 'utf8'),
    ) as IPublishManifest;
    const target = join(out, folder);
    mkdirSync(target, { recursive: true });
    if (!existsSync(join(dir, 'dist'))) {
      throw new Error(`${manifest.name} is not built. Run "pnpm build".`);
    }
    for (const file of manifest.files.filter((name) => existsSync(join(dir, name)))) {
      cpSync(join(dir, file), join(target, file), { recursive: true });
    }
    cpSync(join(ROOT, 'LICENSE'), join(target, 'LICENSE'));
    writeFileSync(
      join(target, 'README.md'),
      absoluteLinks(readFileSync(join(dir, 'README.md'), 'utf8'), folder, manifest.version),
    );
    for (const name of readdirSync(join(target, 'dist'), { recursive: true, encoding: 'utf8' })) {
      const file = join(target, 'dist', name);
      const types = file.replace(/\.js$/, '.d.ts');
      // The copy for the browser goes into each site, so it stays as it is.
      if (file.endsWith('.js') && !name.startsWith(BROWSER_COPY) && existsSync(types)) {
        writeFileSync(file, withSelfTypes(readFileSync(file, 'utf8'), basename(types)));
      }
    }
    const hidden = HIDDEN_IMPORTS[folder];
    if (hidden !== undefined) {
      const file = join(target, hidden.file);
      const lines = hidden.modules.map(
        (name, index) => `// @ts-ignore\ntype THidden${index} = typeof import('${name}');\n`,
      );
      writeFileSync(file, readFileSync(file, 'utf8') + lines.join(''));
    }
    const config = jsrConfig(folder, manifest);
    writeFileSync(join(target, 'deno.json'), `${JSON.stringify(config, null, 2)}\n`);
    hideData(target, DATA_FOLDERS[folder] ?? [], reachedFiles(target, config));
  }
  writeFileSync(
    join(out, 'deno.json'),
    `${JSON.stringify(
      {
        workspace: packages.map(({ folder }) => `./${folder}`),
        nodeModulesDir: 'none',
        lock: false,
      },
      null,
      2,
    )}\n`,
  );
}

/** The specifier of an import, an export or an `import()`, in JavaScript or in TypeScript. */
const MODULE_SPECIFIER =
  /(^[ \t]*(?:import|export)\s+(?:[^"';]*?\sfrom\s+)?|^[ \t]*\}\s*from\s+|\bimport\(\s*)(["'])([^"'\n]+)\2/gm;

/** A file that Deno reads as code: JavaScript, TypeScript, or a declaration file. */
const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/** The comments that Deno puts before the code of a file with JSX, when the package has no JSX settings. */
const JSX_COMMENTS =
  '/** @jsxRuntime classic *//** @jsxFactory React.createElement *//** @jsxFragmentFactory React.Fragment */';

/** An address of a package in the form of Deno: the registry, the name, the range, and the path in it. */
const PACKAGE_ADDRESS = /^(jsr|npm):\/?((?:@[^/@]+\/)?[^/@]+)@([^/]+)(\/.*)?$/;

/**
 * @summary Changes the specifier of each import in a file, and not the examples in its comments.
 * @param {string} text The code.
 * @param {(specifier: string) => string} change Returns the new specifier.
 * @returns {string} The code with the new specifiers.
 */
function changeSpecifiers(text: string, change: (specifier: string) => string): string {
  return text.replace(
    MODULE_SPECIFIER,
    (all: string, start: string, quote: string, specifier: string, offset: number) => {
      const line = text.slice(text.lastIndexOf('\n', offset) + 1, offset);
      return /^\s*(?:\*|\/[/*])/.test(line) ? all : `${start}${quote}${change(specifier)}${quote}`;
    },
  );
}

/**
 * @summary Finds the files that the entry points of a staged package reach. The search follows the declaration files too.
 * @param {string} dir The folder of the staged package.
 * @param {IJsrConfig} config Its config.
 * @returns {Set<string>} The paths of the files.
 */
function reachedFiles(dir: string, config: IJsrConfig): Set<string> {
  const seen = new Set(Object.values(config.exports).map((path) => join(dir, path)));
  // A set gives the values that the loop adds too.
  for (const file of seen) {
    const text = readFileSync(file, 'utf8');
    const isTypes = file.endsWith('.d.ts');
    const add = (path: string): void => {
      if (existsSync(path)) {
        seen.add(path);
      }
    };
    if (!isTypes && text.includes(SELF_TYPES)) {
      add(typesOf(file));
    }
    changeSpecifiers(text, (specifier) => {
      if (specifier.startsWith('.')) {
        const target = join(dirname(file), specifier);
        add(isTypes ? typesOf(target) : target);
        // A script with no comment for its types can have a declaration file beside it.
        add(isTypes ? target : typesOf(target));
      }
      return specifier;
    });
  }
  return seen;
}

/**
 * @summary Returns the path of the declaration file of a JavaScript file.
 * @param {string} file The path of the JavaScript file.
 * @returns {string} The path.
 */
function typesOf(file: string): string {
  return file.replace(/\.js$/, '.d.ts');
}

/**
 * @summary Changes a staged package as `deno publish` does before it sends the files.
 *
 * @description
 * Deno reads **every** file of the package that has the name of a code file, and not only the files that
 * an entry point reaches. In each one it writes the full address of the packages:
 *
 * | Import                   | In the import map             | Becomes                    |
 * | ------------------------ | ----------------------------- | -------------------------- |
 * | `yaml`                   | `npm:yaml@2.0.0`              | `npm:yaml@2.0.0`           |
 * | `@tsdocurator/core/model`| `jsr:@tsdocurator/core@^1.0.0`| `jsr:@tsdocurator/core@^1.0.0/model` |
 * | `vite`                   | No                            | `./vite`, which is wrong   |
 *
 * It also puts comments about JSX at the start of a `.tsx` file.
 *
 * The last line of the table broke 1.0.0 on JSR (B-021): the scripts for the browser and the templates import
 * packages that the package itself does not use.
 *
 * @param {string} dir The folder of the staged package. The function changes it.
 * @returns {void}
 */
export function toDenoForm(dir: string): void {
  const { imports } = JSON.parse(readFileSync(join(dir, 'deno.json'), 'utf8')) as IJsrConfig;
  const names = Object.keys(imports).filter((key) => !key.endsWith('/'));
  for (const path of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const file = join(dir, path);
    if (!CODE_FILE.test(path) || !statSync(file).isFile()) {
      continue;
    }
    const text = readFileSync(file, 'utf8');
    const changed = changeSpecifiers(text, (specifier) => {
      if (/^(?:\.|\/|#|[a-z][\w+.-]*:)/i.test(specifier)) {
        return specifier;
      }
      const name = names.find((key) => specifier === key || specifier.startsWith(`${key}/`));
      return name === undefined
        ? `./${specifier}`
        : `${imports[name] as string}${specifier.slice(name.length)}`;
    });
    if (changed !== text || path.endsWith('x')) {
      writeFileSync(file, `${path.endsWith('x') ? JSX_COMMENTS : ''}${changed}`);
    }
  }
}

/**
 * @summary Turns a staged package into the npm package that JSR makes from it.
 *
 * @description
 * This is a model of `deno publish` and of npm.jsr.io for the package check, because nothing can run
 * JSR on a computer. It follows what the npm packages of ESLint, WebKrnl and tsdocurator on JSR show:
 *
 * - Deno changes the imports of every code file first ({@linkcode toDenoForm}).
 * - The name is `@jsr/<scope>__<name>`, and there is no `bin`.
 * - The dependencies are only the ones that the files import. The search starts at the entry points,
 *   and follows the declaration files too.
 * - Only those files get the new names of the packages in their imports. Every other file is a copy.
 *
 * @param {string} dir The folder of the staged package. The function changes it.
 * @returns {void}
 */
export function toNpmForm(dir: string): void {
  const config = JSON.parse(readFileSync(join(dir, 'deno.json'), 'utf8')) as IJsrConfig;
  const npmName = (name: string): string => `@jsr/${name.slice(1).replace('/', '__')}`;
  const dependencies: Record<string, string> = {};
  toDenoForm(dir);
  for (const file of reachedFiles(dir, config)) {
    const text = changeSpecifiers(readFileSync(file, 'utf8'), (specifier) => {
      const [, kind, name = '', range = '', path = ''] = PACKAGE_ADDRESS.exec(specifier) ?? [];
      if (kind === undefined) {
        return specifier;
      }
      const actual = kind === 'jsr' ? npmName(name) : name;
      dependencies[actual] = range;
      return `${actual}${path}`;
    });
    writeFileSync(file, text);
  }
  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify(
      {
        name: npmName(config.name),
        version: config.version,
        type: 'module',
        dependencies,
        exports: Object.fromEntries(
          Object.entries(config.exports).map(([path, file]) => [
            path,
            { types: typesOf(file), default: file },
          ]),
        ),
      },
      null,
      2,
    )}\n`,
  );
}
