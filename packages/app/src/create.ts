/**
 * @fileoverview
 * @summary Writes a new framework project from a template.
 * @description
 * The files of a template come from two folders. A file of the framework wins:
 *
 * ```text
 *   templates/shared/     index.html, README.md, tsconfig.json, src/style.css ...
 *   templates/<name>/     package.json, vite.config.ts, src/main.ts ...
 * ```
 *
 * `{{title}}` and the other names in double braces get their values. `.tsdocurator/app.json` keeps
 * the text of every file, because a later update of the template needs it to find the changes of
 * the user (`tsdocurator upgrade-app`, M11.2).
 * @author MathAid
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { escapeHtml } from '@tsdocurator/site';
import { APP_FILE, folderEntries } from '@tsdocurator/workspace';

/** The folder of the templates. The path is the same from `src` and from `dist`. */
const TEMPLATES = fileURLToPath(new URL('../templates/', import.meta.url));

/**
 * @summary What differs in the shared files, by framework.
 */
interface IFrameworkFacts {
  /** The extension of `src/main`. */
  readonly entry: string;
  /** The file with the parts of a page. */
  readonly shell: string;
}

/**
 * @summary The facts of each framework.
 */
const FACTS = {
  /** Plain TypeScript. */
  vanilla: { entry: 'ts', shell: 'src/page.ts' },
  /** Vue. */
  vue: { entry: 'ts', shell: 'src/App.vue' },
  /** React. */
  react: { entry: 'tsx', shell: 'src/App.tsx' },
} as const satisfies Record<string, IFrameworkFacts>;

/**
 * @summary A framework that has a template.
 * @public
 */
export type Framework = keyof typeof FACTS;

/**
 * @summary The frameworks that have a template.
 * @type {readonly Framework[]}
 * @public
 */
export const FRAMEWORKS: readonly Framework[] = Object.keys(FACTS) as Framework[];

/**
 * @summary The options of {@linkcode createApp}.
 * @public
 */
export interface ICreateAppOptions {
  /** The folder of the new project. It must be empty, or not there. */
  readonly app: string;
  /** The root of the workspace that the docs come from. */
  readonly root: string;
  /** The framework. */
  readonly framework: Framework;
  /** The title of the docs. */
  readonly title: string;
}

/**
 * @summary Lists the files under a folder.
 * @param {string} folder The folder.
 * @param {string} [at] The path of the folder in the result, with `/` at its end. Default: `''`.
 * @returns {string[]} The paths, with `/` separators.
 */
function filesIn(folder: string, at = ''): string[] {
  return folderEntries(folder).flatMap((entry) =>
    entry.isDirectory()
      ? filesIn(join(folder, entry.name), `${at}${entry.name}/`)
      : [`${at}${entry.name}`],
  );
}

/**
 * @summary Makes a package name from a folder name.
 * @param {string} name The folder name.
 * @returns {string} A name that npm accepts.
 */
function packageName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[._-]+/, '') || 'docs-app'
  );
}

/**
 * @summary Writes a new framework project.
 *
 * @description
 * The project has every file except the generated zone, which `writeZone` writes. The function
 * never writes into a folder that has files.
 *
 * @example
 * Example 1: A Vue project beside the packages
 * ```ts
 * createApp({ app: '/repo/docs-app', root: '/repo', framework: 'vue', title: 'Queues' });
 * ```
 *
 * @example
 * Example 2: Every framework that has a template
 * ```ts
 * for (const framework of FRAMEWORKS) {
 *   createApp({ app: `/tmp/${framework}`, root: '/repo', framework, title: 'Queues' });
 * }
 * ```
 *
 * @param {ICreateAppOptions} options The folder, the workspace, the framework and the title.
 * @returns {string[]} The paths of the files, relative to the project.
 *
 * @throws {Error} When the folder has files.
 *
 * @public
 */
export function createApp(options: ICreateAppOptions): string[] {
  const app = resolve(options.app);
  if (existsSync(app) && readdirSync(app).length > 0) {
    throw new Error(`The folder ${app} has files. Name a folder that is empty, or not there yet.`);
  }
  const facts: IFrameworkFacts = FACTS[options.framework];
  const root = relative(app, resolve(options.root)).split(sep).join('/') || '.';
  const values: Readonly<Record<string, string>> = {
    name: packageName(basename(app)),
    // The path is a word of a command in package.json.
    root: /\s/.test(root) ? `\\"${root}\\"` : root,
    ...facts,
  };
  const files = new Map<string, string>();
  for (const source of ['shared', options.framework]) {
    const folder = join(TEMPLATES, source);
    for (const path of filesIn(folder)) {
      const text = readFileSync(join(folder, path), 'utf8').replace(/\r\n/g, '\n');
      const title = path.endsWith('.html') ? escapeHtml(options.title) : options.title;
      files.set(
        // npm leaves a .gitignore out of a package, so the template has another name for it.
        path.replace(/^_gitignore$/, '.gitignore'),
        text.replace(/\{\{(\w+)\}\}/g, (all, name: string) =>
          name === 'title' ? title : (values[name] ?? all),
        ),
      );
    }
  }
  const paths = [...files.keys()].sort();
  files.set(
    APP_FILE,
    `${JSON.stringify(
      {
        format: 1,
        note: 'tsdocurator made this project. "files" has the first copy of the template, for updates. Commit this file, and do not change it.',
        framework: options.framework,
        bundler: 'vite',
        files: Object.fromEntries(paths.map((path) => [path, files.get(path)])),
      },
      null,
      2,
    )}\n`,
  );
  for (const [path, text] of files) {
    const target = join(app, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return paths;
}
