/**
 * @fileoverview
 * @summary The templates of the framework projects, and the first copy that each project keeps.
 * @description
 * The files of a template come from two or three folders. The last folder that has a file wins:
 *
 * ```text
 *   templates/shared/     README.md, src/style.css ...       every framework
 *   templates/vite/       index.html, tsconfig.json ...      the frameworks on Vite
 *   templates/<name>/     package.json, src/main.ts ...      one framework
 * ```
 *
 * `_hosting.md` is not a file of the project. It is the part of the README about servers.
 *
 * `{{title}}` and the other names in double braces get their values. `.tsdocurator/app.json` keeps
 * the values and the text of every file, because an update of the template needs them to find the
 * changes of the user (`upgrade.ts`).
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  /** The file, or the folder, with the document of a page. */
  readonly document: string;
  /** The program that builds the project. */
  readonly bundler: string;
  /** The folders of the template. The last one wins. */
  readonly layers: readonly string[];
}

/**
 * @summary The facts that all the frameworks on Vite share.
 */
const ON_VITE = { document: 'index.html', entry: 'ts', bundler: 'vite' } as const;

/**
 * @summary The facts of each framework.
 */
const FACTS = {
  /** Plain TypeScript. */
  vanilla: { ...ON_VITE, shell: 'src/page.ts', layers: ['shared', 'vite', 'vanilla'] },
  /** Vue. */
  vue: { ...ON_VITE, shell: 'src/App.vue', layers: ['shared', 'vite', 'vue'] },
  /** React. */
  react: {
    ...ON_VITE,
    entry: 'tsx',
    shell: 'src/App.tsx',
    layers: ['shared', 'vite', 'react'],
  },
  /** Svelte. */
  svelte: { ...ON_VITE, shell: 'src/App.svelte', layers: ['shared', 'vite', 'svelte'] },
  /** Astro. Each page has a document of its own. */
  astro: {
    entry: 'ts',
    shell: 'src/layouts/Docs.astro',
    document: 'src/pages/',
    bundler: 'vite',
    layers: ['shared', 'astro'],
  },
  /** Angular, with the builder of its CLI. */
  angular: {
    entry: 'ts',
    shell: 'src/app/app.html',
    document: 'index.html',
    bundler: 'angular-cli',
    layers: ['shared', 'angular'],
  },
} as const satisfies Record<string, IFrameworkFacts>;

/**
 * @summary A framework that has a template.
 * @public
 */
export type TFramework = keyof typeof FACTS;

/**
 * @summary The frameworks that have a template.
 * @type {readonly TFramework[]}
 * @public
 */
export const FRAMEWORKS: readonly TFramework[] = Object.keys(FACTS) as TFramework[];

/**
 * @summary The values that a user gave a project when they made it.
 * @internal
 */
export interface ITemplateValues {
  /** The title of the docs. */
  readonly title: string;
  /** The name in `package.json`. */
  readonly name: string;
  /** The path from the project to the workspace, with `/` separators. */
  readonly root: string;
}

/**
 * @summary What a project keeps about its template: the content of `.tsdocurator/app.json`.
 * @internal
 */
export interface IAppRecord {
  /** The framework. */
  readonly framework: TFramework;
  /** The values. */
  readonly values: ITemplateValues;
  /** The text of each file of the template, by path, as the project got it. */
  readonly files: Readonly<Record<string, string>>;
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

/** The part of the README about servers. Each layer with a document has one. */
const HOSTING = '_hosting.md';

/**
 * @summary Writes the title of the docs for the language of a file.
 * @param {string} path The path of the file.
 * @param {string} title The title.
 * @returns {string} The title: HTML in a document, the inside of a string in a script, else as it is.
 */
function titleIn(path: string, title: string): string {
  if (path.endsWith('.html')) {
    return escapeHtml(title);
  }
  return path.endsWith('.astro')
    ? JSON.stringify(title).slice(1, -1).replaceAll("'", "\\'")
    : title;
}

/**
 * @summary Makes the files of a template, with the values of a project.
 *
 * @example
 * Example 1: The files of a Vue project
 * ```ts
 * const files = templateFiles('vue', { title: 'Queues', name: 'docs-app', root: '..' });
 * files.get('src/App.vue');
 * ```
 *
 * @example
 * Example 2: The values are in the text
 * ```ts
 * templateFiles('react', values).get('package.json')?.includes('"name": "docs-app"'); // true
 * ```
 *
 * @param {TFramework} framework The framework.
 * @param {ITemplateValues} values The values.
 * @returns {Map<string, string>} The text of each file, by path, in the order of the paths.
 *
 * @internal
 */
export function templateFiles(framework: TFramework, values: ITemplateValues): Map<string, string> {
  const { layers, ...facts } = FACTS[framework];
  const sources = new Map<string, string>();
  for (const layer of layers) {
    const folder = join(TEMPLATES, layer);
    for (const path of filesIn(folder)) {
      sources.set(path, readFileSync(join(folder, path), 'utf8').replace(/\r\n/g, '\n'));
    }
  }
  const known: Readonly<Record<string, string>> = {
    name: values.name,
    // The path is a word of a command in package.json.
    root: /\s/.test(values.root) ? `\\"${values.root}\\"` : values.root,
    ...facts,
    hosting: sources.get(HOSTING)?.trimEnd() ?? '',
  };
  sources.delete(HOSTING);
  const files = new Map<string, string>();
  for (const [path, text] of sources) {
    files.set(
      // npm leaves a .gitignore out of a package, so the template has another name for it.
      path.replace(/^_gitignore$/, '.gitignore'),
      text.replace(/\{\{(\w+)\}\}/g, (all, name: string) =>
        name === 'title' ? titleIn(path, values.title) : (known[name] ?? all),
      ),
    );
  }
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * @summary Makes the text of `.tsdocurator/app.json`.
 *
 * @example
 * Example 1: The record of a new project
 * ```ts
 * writeFileSync(join(app, APP_FILE), appRecordText({ framework: 'vue', values, files }));
 * ```
 *
 * @example
 * Example 2: Read the text again
 * ```ts
 * JSON.parse(appRecordText(record)).framework; // 'vue'
 * ```
 *
 * @param {IAppRecord} record The framework, the values and the files.
 * @returns {string} The text.
 *
 * @internal
 */
export function appRecordText({ framework, values, files }: IAppRecord): string {
  const record = {
    format: 1,
    note: 'tsdocurator made this project. "files" has the first copy of the template, for "tsdocurator upgrade-app". Commit this file, and do not change it.',
    framework,
    bundler: FACTS[framework].bundler,
    values,
    files,
  };
  return `${JSON.stringify(record, null, 2)}\n`;
}

/**
 * @summary Reads what a project keeps about its template.
 *
 * @example
 * Example 1: The framework of a project
 * ```ts
 * readAppRecord('/repo/docs-app').framework; // 'vue'
 * ```
 *
 * @example
 * Example 2: A folder that is no project
 * ```ts
 * readAppRecord('/repo'); // throws
 * ```
 *
 * @param {string} app The folder of the project.
 * @returns {IAppRecord} The record.
 *
 * @throws {Error} When the file is not there, or when it does not have the format.
 *
 * @internal
 */
export function readAppRecord(app: string): IAppRecord {
  const file = join(app, APP_FILE);
  let record: Partial<IAppRecord> | null;
  try {
    record = JSON.parse(readFileSync(file, 'utf8')) as Partial<IAppRecord> | null;
  } catch (error) {
    throw new Error(`The file ${file} cannot be read: ${(error as Error).message}`, {
      cause: error,
    });
  }
  const { framework, values, files } = record ?? {};
  const isText = (value: unknown): boolean => typeof value === 'string';
  if (
    !FRAMEWORKS.some((each) => each === framework) ||
    ![values?.title, values?.name, values?.root].every(isText) ||
    typeof files !== 'object' ||
    files === null ||
    !Object.values(files).every(isText)
  ) {
    throw new Error(
      `The file ${file} does not have the format of a framework project. Get it back from git.`,
    );
  }
  return record as IAppRecord;
}
