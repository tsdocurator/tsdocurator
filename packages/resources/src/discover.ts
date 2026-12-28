/**
 * @fileoverview
 * @summary Finds the resources of a workspace: the READMEs, the Markdown files of the resource folders, the Markdown files they link to, and the local files they embed.
 * @description
 * Discovery starts from three sources and follows the local links of each document:
 *
 * ```text
 *   README.md of the root and of each project  --+
 *   *.md under the resource folders (docs/)    --+--> resources --> links --> *.md: more resources
 *                                                                        +--> other files: assets
 * ```
 *
 * - A file of a target locale, `NAME.<locale>.md` or `<locale>/NAME.md` beside `NAME.md`,
 *   is the translation of `NAME.md`, not a resource of its own (M8.3).
 * - An asset must be in the workspace and must not be a secret: `.env` files, keys and
 *   certificates are never copied (R-06). Such a link is a diagnostic.
 * - A local link to a file that does not exist is a diagnostic too.
 *
 * Every path in the result is relative to the workspace root, with `/` separators.
 *
 * @example
 * The resources of a workspace
 * ```ts
 * const { resources, assets, diagnostics } = discoverResources('/repo', { projects });
 * ```
 * @author MathAid
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

import type {
  ILandingFile,
  ILandingText,
  IModelDiagnostic,
  IResource,
  IResourceTranslation,
  TJsonValue,
  TResourceType,
} from '@tsdocurator/core/model';
import { globToRegExp, isAppProject } from '@tsdocurator/workspace';

import { splitFrontMatter, type IFrontMatter } from './front-matter.ts';
import { htmlLinks, markdownLinks, renderMarkdown, type IMarkdownScan } from './markdown.ts';
import { documentHash } from './translate.ts';

/**
 * @summary A project, as far as discovery needs it.
 * @public
 */
export interface IResourceProject {
  /** The name of the project. */
  readonly name: string;
  /** The folder of the project, relative to the workspace root. Empty for the root. */
  readonly dir: string;
}

/**
 * @summary The options of {@linkcode discoverResources}.
 * @public
 */
export interface IDiscoverResourcesOptions {
  /** The resource folders, relative to the workspace root. Default: `["docs"]`. A missing folder is a diagnostic only when it is configured. */
  readonly folders?: readonly string[];
  /** Adds the README of the root and of each project. Default: `true`. */
  readonly readme?: boolean;
  /** Globs of files to leave out, relative to the workspace root, such as `docs/drafts/**`. */
  readonly exclude?: readonly string[];
  /** The projects, for their READMEs and to know which project a file belongs to. */
  readonly projects?: readonly IResourceProject[];
  /** The target locales, to find the translations of whole files. */
  readonly locales?: readonly string[];
  /** The example files, relative to the workspace root. They are not resources, but their links are read too. */
  readonly examples?: readonly string[];
  /** The landing page, relative to the workspace root: a Markdown or an HTML file. It is not a resource, but its links are read too. */
  readonly landing?: string;
}

/**
 * @summary A `{@link}` tag of a resource or of an example file.
 * @public
 */
export interface IResourceReference {
  /** The reference, such as `Queue#peek`. */
  readonly target: string;
  /** The file that has the tag, relative to the workspace root. */
  readonly file: string;
  /** The line of the file, from 1. */
  readonly line: number;
  /** The project whose folder has the file. */
  readonly project?: string;
}

/**
 * @summary What {@linkcode discoverResources} found.
 * @public
 */
export interface IResourceDiscovery {
  /** The resources, in path order. */
  readonly resources: readonly IResource[];
  /** The local files that the resources embed or link to, in path order. */
  readonly assets: readonly string[];
  /** The landing page, when the options name a file that exists. */
  readonly landing?: ILandingFile;
  /** The `{@link}` tags of the resources and of the example files, to resolve against the model. */
  readonly references: readonly IResourceReference[];
  /** The problems: broken links, links out of the workspace, secret files, bad front matter. */
  readonly diagnostics: readonly IModelDiagnostic[];
}

/**
 * @summary The layouts that front matter can name.
 * @type {ReadonlySet<TResourceType>}
 */
const TYPES: ReadonlySet<TResourceType> = new Set<TResourceType>([
  'document',
  'architecture',
  'plan',
  'roadmap',
  'milestones',
  'conventions',
  'tutorial',
  'changelog',
  'guide',
]);

/**
 * @summary The layout of a file with no `type` in its front matter, by its name in capitals.
 * @type {Readonly<Record<string, TResourceType>>}
 */
const TYPE_BY_NAME: Readonly<Record<string, TResourceType>> = {
  /** `ARCHITECTURE.md`. */
  ARCHITECTURE: 'architecture',
  /** `PLAN.md`. */
  PLAN: 'plan',
  /** `ROADMAP.md`. */
  ROADMAP: 'roadmap',
  /** `MILESTONES.md`. */
  MILESTONES: 'milestones',
  /** `CONVENTIONS.md`. */
  CONVENTIONS: 'conventions',
  /** `TUTORIAL.md`. */
  TUTORIAL: 'tutorial',
  /** `CHANGELOG.md`. */
  CHANGELOG: 'changelog',
  /** `CHANGES.md`. */
  CHANGES: 'changelog',
  /** `HISTORY.md`. */
  HISTORY: 'changelog',
};

/**
 * @summary Files that are never copied, because they can hold secrets (R-06).
 * @type {readonly RegExp[]}
 */
const SECRET_FILES: readonly RegExp[] = [
  /^\.env(\..*)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore|kdbx)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /^\.npmrc$/i,
  /^\.netrc$/i,
];

/**
 * @summary Source files of JavaScript and TypeScript, which are pages of the site, not assets.
 * @type {RegExp}
 */
const CODE_FILE = /\.[cm]?[jt]sx?$/i;

/**
 * @summary Folders that discovery never walks.
 * @type {ReadonlySet<string>}
 */
const SKIPPED_FOLDERS: ReadonlySet<string> = new Set(['node_modules', '.git']);

/**
 * @summary Tells if a path names a Markdown file.
 * @param {string} path The path.
 * @returns {boolean} `true` for `.md` and `.markdown`.
 */
function isMarkdown(path: string): boolean {
  return /\.(md|markdown)$/i.test(path);
}

/**
 * @summary Tells if a file can hold a secret, by its name.
 *
 * @description
 * The names are `.env` and `.env.*`, keys and certificates (`.pem`, `.key`, `.p12`,
 * `.pfx`, `.jks`, `.keystore`, `.kdbx`), SSH keys (`id_rsa`, `id_ed25519` and the others,
 * with or without `.pub`), and `.npmrc` and `.netrc`, which can hold tokens.
 *
 * @example
 * Example 1: A key is a secret
 * ```ts
 * isSecretFile('certs/server.key'); // true
 * ```
 *
 * @example
 * Example 2: An image is not
 * ```ts
 * isSecretFile('docs/logo.png'); // false
 * ```
 *
 * @param {string} path The path of the file.
 * @returns {boolean} `true` when the file must not be copied.
 *
 * @public
 */
export function isSecretFile(path: string): boolean {
  const name = posix.basename(path);
  return SECRET_FILES.some((pattern) => pattern.test(name));
}

/**
 * @summary Lists the Markdown files under a folder, with paths relative to the root.
 * @param {string} root The workspace root.
 * @param {string} folder The folder, relative to the root.
 * @returns {string[]} The files, sorted.
 */
function markdownFiles(root: string, folder: string): string[] {
  const out: string[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name) && !isAppProject(join(root, path))) {
          walk(path);
        }
      } else if (entry.isFile() && isMarkdown(entry.name)) {
        out.push(path);
      }
    }
  };
  walk(folder);
  return out.sort();
}

/**
 * @summary Turns a local address of a document into a path relative to the workspace root.
 *
 * @description
 * The anchor and the query are removed, and `%` escapes are decoded. An address that
 * starts with `/` is relative to the root, as on GitHub. A remote address (with a scheme
 * or `//`) and an anchor alone give `undefined`. A path that leaves the root gives `..`.
 *
 * @example
 * Example 1: A relative link
 * ```ts
 * resolveLocalLink('docs/GUIDE.md', '../README.md#install'); // 'README.md'
 * ```
 *
 * @example
 * Example 2: Remote addresses and anchors
 * ```ts
 * resolveLocalLink('docs/GUIDE.md', 'https://example.com'); // undefined
 * resolveLocalLink('docs/GUIDE.md', '#install'); // undefined
 * ```
 *
 * @param {string} from The document, relative to the root.
 * @param {string} href The address.
 * @returns {string | undefined} The path, `..` when it leaves the root, or `undefined`.
 *
 * @public
 */
export function resolveLocalLink(from: string, href: string): string | undefined {
  const address = href.trim();
  if (address === '' || address.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(address)) {
    return undefined;
  }
  if (address.startsWith('//')) {
    return undefined;
  }
  let path = address.split('#')[0]?.split('?')[0] ?? '';
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed escape: keep the address as written.
  }
  if (path === '') {
    return undefined;
  }
  const joined = path.startsWith('/')
    ? posix.normalize(path.slice(1))
    : posix.normalize(posix.join(posix.dirname(from), path));
  return joined.startsWith('../') || joined === '..' ? '..' : joined.replace(/\/$/, '');
}

/**
 * @summary Lists the files that can be the translation of a whole file.
 * @param {string} path The source, relative to the root, for example `docs/GUIDE.md`.
 * @param {string} locale The locale, for example `pt-BR`.
 * @returns {string[]} `docs/GUIDE.pt-BR.md` and `docs/pt-BR/GUIDE.md`.
 */
function translationFiles(path: string, locale: string): string[] {
  const folder = posix.dirname(path);
  const name = posix.basename(path);
  return [
    posix.join(folder, name.replace(/(\.(?:md|markdown|html?))$/i, `.${locale}$1`)),
    posix.join(folder, locale, name),
  ];
}

/**
 * @summary Finds the deepest project whose folder has a file.
 * @param {readonly IResourceProject[]} projects The projects.
 * @param {string} path The file, relative to the root.
 * @returns {string | undefined} The name of the project.
 */
function projectOf(projects: readonly IResourceProject[], path: string): string | undefined {
  let best: IResourceProject | undefined;
  for (const project of projects) {
    if (project.dir === '' || path.startsWith(`${project.dir}/`)) {
      if (best === undefined || project.dir.length > best.dir.length) {
        best = project;
      }
    }
  }
  return best?.name;
}

/**
 * @summary Finds the resources of a workspace and the files they link to.
 *
 * @description
 * The function reads the READMEs, then every Markdown file of the resource folders, then
 * every Markdown file that one of them links to, until no new file is found. For each
 * file it keeps the front matter, the body, the title and the layout:
 *
 * - The title is `title` in the front matter, else the first `#` heading, else the file name.
 * - The layout is `type` in the front matter, else it comes from the file name
 *   (`CHANGELOG.md` is a changelog, `ARCHITECTURE.md` an architecture), else `document`.
 *
 * A file `NAME.<locale>.md`, or `<locale>/NAME.md`, beside `NAME.md` is a translation of the
 * whole file, for each locale of `options.locales`. It is in `translations` of its source,
 * and its links are read too. When its front matter has a `sourceHash` that is not the hash
 * of the source, the translation is outdated, which is a diagnostic.
 *
 * Links to other files that exist in the workspace become assets, except files that can
 * hold secrets. The links of the `examples` files count too. Links to files that do not exist, to files out of the workspace, and to
 * secret files are diagnostics with the source `resource`.
 *
 * @example
 * Example 1: The default sources
 * ```ts
 * discoverResources(root, { projects: model.projects.map((project) => project.info) });
 * ```
 *
 * @example
 * Example 2: Other folders, no READMEs, French translations
 * ```ts
 * discoverResources(root, { folders: ['guides'], readme: false, locales: ['fr'] });
 * ```
 *
 * @param {string} root The absolute path of the workspace root.
 * @param {IDiscoverResourcesOptions} [options] The sources and the target locales.
 * @returns {IResourceDiscovery} The resources, the assets and the problems.
 *
 * @public
 */
export function discoverResources(
  root: string,
  options: IDiscoverResourcesOptions = {},
): IResourceDiscovery {
  const projects = options.projects ?? [];
  const locales = options.locales ?? [];
  const excluded = (options.exclude ?? []).map(globToRegExp);
  const diagnostics: IModelDiagnostic[] = [];
  const exists = (path: string): boolean => existsSync(join(root, path));
  const isFile = (path: string): boolean => exists(path) && statSync(join(root, path)).isFile();
  const queue: Array<[path: string, origin: IResource['origin']]> = [];

  if (options.readme !== false) {
    const dirs = [...new Set(['', ...projects.map((project) => project.dir)])];
    for (const dir of dirs) {
      const path = dir === '' ? 'README.md' : `${dir}/README.md`;
      if (isFile(path)) {
        queue.push([path, 'readme']);
      }
    }
  }
  for (const folder of options.folders ?? ['docs']) {
    const clean = folder.replace(/^\.\//, '').replace(/\/+$/, '');
    if (exists(clean) && statSync(join(root, clean)).isDirectory()) {
      for (const path of markdownFiles(root, clean)) {
        queue.push([path, 'folder']);
      }
    } else if (options.folders !== undefined) {
      diagnostics.push({
        source: 'resource',
        code: 'missing-folder',
        severity: 'warning',
        message: `The resource folder "${folder}" does not exist.`,
      });
    }
  }

  // The source of a whole-file translation: `docs/GUIDE.md` for `docs/GUIDE.fr.md`.
  const sourceOf = (path: string): string | undefined => {
    const folder = posix.dirname(path);
    const name = posix.basename(path);
    for (const locale of locales) {
      const sources = [
        posix.join(folder, name.replace(`.${locale}.`, '.')),
        posix.join(posix.dirname(folder), name),
      ];
      const source = sources.find(
        (each) => translationFiles(each, locale).includes(path) && isFile(each),
      );
      if (source !== undefined) {
        return source;
      }
    }
    return undefined;
  };

  const resources = new Map<string, IResource>();
  const assets = new Set<string>();
  const references: IResourceReference[] = [];
  const examples = new Set(options.examples ?? []);

  // Follows the addresses of a document: Markdown files become resources, others assets.
  const follow = (
    path: string,
    bodyLine: number,
    scan: IMarkdownScan,
    project: string | undefined,
  ): void => {
    const source = examples.has(path) ? 'example' : 'resource';
    for (const reference of scan.references) {
      references.push({
        target: reference.target,
        file: path,
        line: bodyLine + reference.line - 1,
        ...(project === undefined ? {} : { project }),
      });
    }
    for (const link of scan.links) {
      const target = resolveLocalLink(path, link.href);
      if (target === undefined) {
        continue;
      }
      const line = bodyLine + link.line - 1;
      if (target === '..') {
        diagnostics.push({
          source,
          code: 'outside-workspace',
          severity: 'warning',
          message: `The link "${link.href}" leaves the workspace, so the site cannot have it.`,
          file: path,
          line,
        });
      } else if (!exists(target)) {
        diagnostics.push({
          source,
          code: 'broken-link',
          severity: 'warning',
          message: `The link "${link.href}" goes to a file that does not exist.`,
          file: path,
          line,
        });
      } else if (!isFile(target)) {
        // A folder: the site has no page for it, so the link stays as written.
      } else if (examples.has(target)) {
        // An example file: the site links to the page that shows its examples.
      } else if (isMarkdown(target)) {
        queue.push([target, 'link']);
      } else if (link.kind === 'link' && CODE_FILE.test(target)) {
        // A link to source code: the site links to the page of its module, so it is no asset.
      } else if (isSecretFile(target)) {
        diagnostics.push({
          source,
          code: 'secret-file',
          severity: 'error',
          message: `The link "${link.href}" goes to a file that can hold secrets. tsdocurator does not copy it.`,
          file: path,
          line,
        });
      } else {
        assets.add(target);
      }
    }
  };

  const readFront = (path: string): IFrontMatter => {
    const front = splitFrontMatter(readFileSync(join(root, path), 'utf8'));
    if (front.problem !== undefined) {
      diagnostics.push({
        source: 'resource',
        code: 'front-matter',
        severity: 'warning',
        message: `The front matter cannot be read: ${front.problem}`,
        file: path,
        line: 1,
      });
    }
    return front;
  };

  // Reads the translations of a whole file, one for each locale, and reports their problems.
  const translationsOf = (
    path: string,
    title: string,
    body: string,
    project: string | undefined,
  ): Record<string, IResourceTranslation> => {
    const out: Record<string, IResourceTranslation> = {};
    for (const locale of locales) {
      const files = translationFiles(path, locale).filter(
        (file) => isFile(file) && !excluded.some((pattern) => pattern.test(file)),
      );
      const file = files[0];
      if (file === undefined) {
        continue;
      }
      const warn = (code: string, message: string): void => {
        diagnostics.push({ source: 'resource', code, severity: 'warning', message, file, line: 1 });
      };
      if (files.length > 1) {
        warn(
          'duplicate-translation',
          `"${path}" has more than one translation for ${locale}: ${files.join(', ')}. The site uses the first.`,
        );
      }
      const front = readFront(file);
      const scan = markdownLinks(front.body);
      const hash = documentHash(title, body);
      const known = front.meta['sourceHash'];
      if (known !== undefined && typeof known !== 'string') {
        // YAML reads `sourceHash: 12e4` as a number, so the value needs quotes.
        warn('source-hash', `Put the "sourceHash" in quotes: sourceHash: "${hash}".`);
      } else if (known !== undefined && known !== hash) {
        warn(
          'outdated-translation',
          `"${path}" changed after this translation. Check the translation, then set sourceHash: "${hash}".`,
        );
      }
      const levels = (text: string): string =>
        renderMarkdown(text, { dropTitle: true })
          .headings.map((heading) => heading.level)
          .join();
      if (levels(front.body) !== levels(body)) {
        warn(
          'translation-headings',
          `The headings differ from the headings of "${path}", so links to its sections do not work in this translation.`,
        );
      }
      out[locale] = {
        path: file,
        title:
          typeof front.meta['title'] === 'string' ? front.meta['title'] : (scan.title ?? title),
        body: front.body,
        bodyLine: front.bodyLine,
        state: typeof known !== 'string' ? 'unknown' : known === hash ? 'current' : 'outdated',
      };
      follow(file, front.bodyLine, scan, project);
    }
    return out;
  };

  // Reads the landing page and its texts in the target locales, and the files they link to.
  const landingOf = (named: string): ILandingFile | undefined => {
    const path = posix.normalize(named);
    if (path.startsWith('..') || !isFile(path) || isSecretFile(path)) {
      diagnostics.push({
        source: 'resource',
        code: 'missing-landing',
        severity: 'error',
        message: `The landing page "${named}" is not a file of the workspace.`,
      });
      return undefined;
    }
    const format = isMarkdown(path) ? 'markdown' : 'html';
    const read = (file: string): ILandingText => {
      const front =
        format === 'markdown'
          ? readFront(file)
          : { body: readFileSync(join(root, file), 'utf8'), bodyLine: 1 };
      const scan = format === 'markdown' ? markdownLinks(front.body) : htmlLinks(front.body);
      follow(file, front.bodyLine, scan, projectOf(projects, file));
      return { path: file, body: front.body };
    };
    const translations: Record<string, ILandingText> = {};
    for (const locale of locales) {
      const file = translationFiles(path, locale).find(isFile);
      if (file !== undefined) {
        translations[locale] = read(file);
      }
    }
    return { ...read(path), format, translations };
  };

  for (const path of examples) {
    const front = splitFrontMatter(readFileSync(join(root, path), 'utf8'));
    follow(path, front.bodyLine, markdownLinks(front.body), projectOf(projects, path));
  }
  const landing = options.landing === undefined ? undefined : landingOf(options.landing);
  const landingFiles = new Set(
    landing === undefined
      ? []
      : [landing.path, ...Object.values(landing.translations).map((text) => text.path)],
  );
  while (queue.length > 0) {
    const [path, origin] = queue.shift() as [string, IResource['origin']];
    if (
      landingFiles.has(path) ||
      resources.has(path) ||
      examples.has(path) ||
      excluded.some((pattern) => pattern.test(path))
    ) {
      continue;
    }
    // The source of a translation finds the translation itself, so only the source goes on.
    const source = sourceOf(path);
    if (source !== undefined) {
      queue.push([source, 'link']);
      continue;
    }
    const front = readFront(path);
    const named = front.meta['type'];
    let type: TResourceType =
      TYPE_BY_NAME[
        posix
          .basename(path)
          .replace(/\.(md|markdown)$/i, '')
          .toUpperCase()
      ] ?? 'document';
    if (typeof named === 'string' && TYPES.has(named as TResourceType)) {
      type = named as TResourceType;
    } else if (named !== undefined) {
      diagnostics.push({
        source: 'resource',
        code: 'unknown-type',
        severity: 'warning',
        message: `The type ${JSON.stringify(named)} is not a layout. Use one of: ${[...TYPES].join(', ')}.`,
        file: path,
        line: 1,
      });
    }
    const scan = markdownLinks(front.body);
    const title =
      typeof front.meta['title'] === 'string'
        ? front.meta['title']
        : (scan.title ?? posix.basename(path).replace(/\.(md|markdown)$/i, ''));
    const project = projectOf(projects, path);
    resources.set(path, {
      path,
      origin,
      ...(project === undefined ? {} : { project }),
      title,
      type,
      meta: front.meta as Readonly<Record<string, TJsonValue>>,
      body: front.body,
      bodyLine: front.bodyLine,
      translations: translationsOf(path, title, front.body, project),
    });

    follow(path, front.bodyLine, scan, project);
  }
  const list = [...resources.values()].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
  return {
    resources: list,
    assets: [...assets].sort(),
    ...(landing === undefined ? {} : { landing }),
    references,
    diagnostics,
  };
}
