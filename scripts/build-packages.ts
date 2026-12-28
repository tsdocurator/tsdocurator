/**
 * @fileoverview
 * @summary Builds the packages for a release: the JavaScript, the types, and the parts of WebKrnl that they use.
 * @description
 * In the repository, a package is its `src` folder, and Node.js runs the TypeScript as it is. Node.js does
 * not do that for a package in `node_modules`, so a release needs `dist`:
 *
 * ```text
 *   packages/<name>/src/**.ts --tsc--> packages/<name>/dist/**.js  **.d.ts
 *   @webkrnl/* (canary) -------------> packages/{theme,site}/dist/webkrnl/<name>/
 *                       -------------> packages/site/dist/webkrnl-browser/<name>/
 * ```
 *
 * **WebKrnl is in the packages.** tsdocurator uses a canary build of WebKrnl (A-36). Its address
 * is a file of a GitHub release that WebKrnl deletes after 20 newer ones, and pnpm refuses such an
 * address in a package of a package. So a release has a copy of the modules that it uses, with their
 * license, and `@webkrnl/*` are only development dependencies.
 *
 * - `theme` and `site` run WebKrnl. Their copy has the modules that they reach, and each import is a
 *   relative path.
 * - `site` also gives WebKrnl to the browser. That copy has the files as they are, for `vendorFiles`.
 *
 * @example
 * Build every package
 * ```bash
 * pnpm build
 * ```
 * @author MathAid
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { BROWSER_COPY, VENDOR_FOLDER, vendorFiles } from '../packages/site/src/vendor/index.ts';
import { releasePackages, ROOT, runProgram, type IManifest } from './workspace-packages.ts';

/** The folder of the copy of WebKrnl, in `dist`. */
const BUNDLED = 'webkrnl';

/** A relative import of a TypeScript file in a declaration file. */
const TYPES_IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|^import\s+)(["'])(\.{1,2}\/[^"']+)\.ts\2/gm;

/** An import or an export of a module, in a JavaScript file or in a declaration file. */
const MODULE_IMPORT =
  /(^(?:import|export)\s+(?:[^"';]*?\sfrom\s+)?|^\}\s*from\s+|\bimport\(\s*|\bnew URL\(\s*)(["'])([^"'\n]+)\2/gm;

/**
 * @summary Compiles every package one time, into a folder of its own.
 * @param {string} out The folder.
 * @returns {void}
 * @throws {Error} When the compiler finds an error.
 */
function compile(out: string): void {
  const config = join(out, 'tsconfig.json');
  const posix = (path: string): string => path.split(sep).join('/');
  writeFileSync(
    config,
    JSON.stringify({
      extends: posix(join(ROOT, 'tsconfig.json')),
      compilerOptions: {
        noEmit: false,
        allowImportingTsExtensions: false,
        declaration: true,
        rootDir: posix(join(ROOT, 'packages')),
        outDir: posix(join(out, 'packages')),
        typeRoots: [posix(join(ROOT, 'node_modules', '@types'))],
      },
      include: [posix(join(ROOT, 'packages/*/src/**/*'))],
      exclude: [],
    }),
  );
  const compiler = createRequire(import.meta.url).resolve('@typescript/native/package.json');
  const { bin } = JSON.parse(readFileSync(compiler, 'utf8')) as {
    /** The programs of the package. */
    readonly bin: Readonly<Record<string, string>>;
  };
  const result = runProgram(process.execPath, [
    join(dirname(compiler), bin.tsc as string),
    '-p',
    config,
  ]);
  if (result.status !== 0) {
    throw new Error('The packages do not compile.');
  }
}

/**
 * @summary Changes the relative imports of each declaration file from `.ts` to `.js`. The compiler does this only in JavaScript files.
 * @param {string} folder The folder of the files.
 * @returns {void}
 */
function correctTypes(folder: string): void {
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    if (name.endsWith('.d.ts')) {
      const file = join(folder, name);
      const text = readFileSync(file, 'utf8');
      writeFileSync(file, text.replace(TYPES_IMPORT, '$1$2$3.js$2'));
    }
  }
}

/**
 * @summary Finds the file of a WebKrnl import, as Node.js does.
 * @param {string} specifier The import, such as `@webkrnl/core/testing`.
 * @param {string} from The file that has the import.
 * @returns {string} The path of the JavaScript file.
 * @throws {Error} When a package does not export it.
 */
function webkrnlFile(specifier: string, from: string): string {
  const [scope = '', name = '', ...rest] = specifier.split('/');
  // A package can have more than one copy of WebKrnl beside it, so look from the file.
  let dir = dirname(from);
  while (!existsSync(join(dir, 'node_modules', scope, name))) {
    if (dir === dirname(dir)) {
      throw new Error(`"${from}" imports "${specifier}", which is not installed.`);
    }
    dir = dirname(dir);
  }
  const root = realpathSync(join(dir, 'node_modules', scope, name));
  const { exports } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    /** The entry points. */
    readonly exports: Readonly<Record<string, Readonly<Record<string, string>>>>;
  };
  const file = exports[['.', ...rest].join('/')]?.import;
  if (file === undefined) {
    throw new Error(`"${scope}/${name}" does not export "${specifier}".`);
  }
  return join(root, file);
}

/**
 * @summary Copies the WebKrnl modules that a package runs into its `dist`, and makes each import a relative path.
 *
 * @description
 * The function starts at the files of the package, and follows the imports of WebKrnl in the
 * JavaScript and in the declarations. A module that nothing reaches stays out.
 *
 * @param {string} dir The folder of the package.
 * @returns {number} The number of files.
 */
function bundleWebkrnl(dir: string): number {
  const dist = join(dir, 'dist');
  const copied = new Map<string, string>();
  const placeOf = (source: string): string => {
    // .../node_modules/@webkrnl/<name>/dist/<path>
    const [, name = '', path = ''] =
      /[\\/]node_modules[\\/]@webkrnl[\\/]([^\\/]+)[\\/](.+)$/.exec(source) ?? [];
    const target = join(dist, BUNDLED, name, path);
    if (!copied.has(target)) {
      copied.set(target, source);
      queue.push({ file: target, source });
    }
    return target;
  };
  const queue: Array<{
    /** The file in `dist`. */
    readonly file: string;
    /** The file that it comes from. */
    readonly source: string;
  }> = readdirSync(dist, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.(?:js|d\.ts)$/.test(name))
    .map((name) => ({
      file: join(dist, name),
      source: join(dir, 'src', name),
    }));
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const { file, source } = next;
    const isCopy = copied.has(file);
    const isTypes = file.endsWith('.d.ts');
    const text = readFileSync(isCopy ? source : file, 'utf8');
    const changed = text.replace(
      MODULE_IMPORT,
      (all: string, start: string, quote: string, specifier: string, offset: number) => {
        const isLocal = specifier.startsWith('.');
        const line = text.slice(text.lastIndexOf('\n', offset) + 1, offset);
        // An example in a comment is not an import.
        const isComment = /^\s*\*/.test(line);
        if (isComment || (isLocal ? !isCopy : !specifier.startsWith('@webkrnl/'))) {
          return all;
        }
        const script = isLocal ? join(dirname(source), specifier) : webkrnlFile(specifier, source);
        const target = placeOf(isTypes ? script.replace(/\.js$/, '.d.ts') : script);
        if (isLocal) {
          return all;
        }
        const path = relative(dirname(file), target)
          .split(sep)
          .join('/')
          .replace(/\.d\.ts$/, '.js');
        return `${start}${quote}${path.startsWith('.') ? path : `./${path}`}${quote}`;
      },
    );
    if (isCopy || changed !== text) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, changed);
    }
  }
  for (const [target, source] of copied) {
    const name = relative(join(dist, BUNDLED), target).split(sep)[0] as string;
    const license = join(dist, BUNDLED, name, 'LICENSE');
    if (!existsSync(license)) {
      const root = source.slice(0, source.lastIndexOf(`${sep}@webkrnl${sep}${name}${sep}`));
      cpSync(join(root, '@webkrnl', name, 'LICENSE'), license);
    }
  }
  return copied.size;
}

/**
 * @summary Copies the WebKrnl modules that the site gives to the browser into the `dist` of the site.
 * @param {string} dir The folder of the package.
 * @returns {number} The number of files.
 */
function copyBrowserModules(dir: string): number {
  const files = vendorFiles({ playground: true, signIn: true });
  for (const [path, text] of files) {
    const [name = '', ...rest] = path.slice(VENDOR_FOLDER.length + 1).split('/');
    // The files of a package are in its `dist`, and the license is beside it.
    const place = rest.join('/') === 'LICENSE' ? rest : ['dist', ...rest];
    const target = join(dir, 'dist', BROWSER_COPY, name, ...place);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return files.size;
}

/**
 * @summary Returns the dependencies that a user of a package cannot install: an address, or a path on this computer.
 * @param {IManifest} manifest The manifest.
 * @returns {string[]} The names.
 */
function strangeDependencies(manifest: IManifest): string[] {
  return Object.entries({ ...manifest.dependencies, ...manifest.peerDependencies })
    .filter(([, range]) => !/^(?:workspace:|[\d^~<>=*])/.test(range))
    .map(([name]) => name);
}

/**
 * @summary Builds the `dist` folder of every package that a release has.
 *
 * @example
 * Example 1: Before a publish
 * ```ts
 * buildPackages();
 * ```
 *
 * @example
 * Example 2: With a line for each package
 * ```ts
 * buildPackages((line) => console.log(line));
 * ```
 *
 * @param {(line: string) => void} [log] Gets one line for each package. Default: nothing.
 * @returns {void}
 * @throws {Error} When the packages do not compile, or when a package needs something that a user cannot install.
 */
export function buildPackages(log: (line: string) => void = () => {}): void {
  const packages = releasePackages();
  for (const { manifest } of packages) {
    const strange = strangeDependencies(manifest);
    if (strange.length > 0) {
      throw new Error(
        `${manifest.name}: a user cannot install ${strange.join(', ')}. Put a copy in "dist", and name them in "devDependencies".`,
      );
    }
  }
  // The files of a package must not see the `node_modules` of another one, so the folder is outside.
  const out = mkdtempSync(join(tmpdir(), 'tsdocurator-build-'));
  try {
    compile(out);
    for (const { folder, dir, manifest } of packages) {
      const dist = join(dir, 'dist');
      rmSync(dist, { recursive: true, force: true });
      cpSync(join(out, 'packages', folder, 'src'), dist, { recursive: true });
      correctTypes(dist);
      // pnpm adds the license of the root only to a package with no license file in it, and the
      // copies of WebKrnl have one. Git ignores this copy.
      cpSync(join(ROOT, 'LICENSE'), join(dir, 'LICENSE'));
      const runs = manifest.devDependencies?.['@webkrnl/core'] !== undefined;
      const bundled =
        (runs ? bundleWebkrnl(dir) : 0) + (folder === 'site' ? copyBrowserModules(dir) : 0);
      const count = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) =>
        entry.isFile(),
      ).length;
      log(`${manifest.name}: ${count} files${bundled === 0 ? '' : `, ${bundled} of WebKrnl`}`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildPackages((line) => console.log(line));
  console.log(`Built in ${fileURLToPath(new URL('../packages', import.meta.url))}.`);
}
