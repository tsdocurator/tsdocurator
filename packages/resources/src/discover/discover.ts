/**
 * @fileoverview
 * @summary Finds the resources of a workspace: the READMEs, the Markdown files of the resource folders, the Markdown files they link to, and the local files they embed.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, posix } from 'node:path';
import {
  DIAGNOSTIC_SOURCE,
  RESOURCE_TYPE,
  SEVERITY,
  type ILandingFile,
  type ILandingText,
  type IModelDiagnostic,
  type IResource,
  type IResourceTranslation,
  type TJsonValue,
  type TResourceType,
} from '@tsdocurator/core/model';
import { globToRegExp } from '@tsdocurator/workspace';
import type { IFrontMatter } from '../front-matter/front-matter.types.ts';
import { splitFrontMatter } from '../front-matter/index.ts';
import { htmlLinks, markdownLinks, renderMarkdown } from '../markdown/index.ts';
import type { IMarkdownScan } from '../markdown/markdown.types.ts';
import { ADDRESS_KIND } from '../markdown-parser/markdown-parser.const.ts';
import { isFile, isFolder, isThere, readText } from '../resources.io.ts';
import { documentHash } from '../translate/index.ts';
import { CODE_FILE, RESOURCE_TYPES, TYPE_BY_NAME } from './discover.const.ts';
import { markdownFiles } from './discover.io.ts';
import { isMarkdown, isResourceType, isSecretFile } from './discover.schema.ts';
import type {
  IDiscoverResourcesOptions,
  IResourceDiscovery,
  IResourceReference,
} from './discover.types.ts';
import { projectOf, resolveLocalLink, translationFiles } from './discover.utils.ts';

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
  const exists = (path: string): boolean => isThere(join(root, path));
  const isLocalFile = (path: string): boolean => isFile(join(root, path));
  const queue: Array<[path: string, origin: IResource['origin']]> = [];

  if (options.readme !== false) {
    const dirs = [...new Set(['', ...projects.map((project) => project.dir)])];
    for (const dir of dirs) {
      const path = dir === '' ? 'README.md' : `${dir}/README.md`;
      if (isLocalFile(path)) {
        queue.push([path, 'readme']);
      }
    }
  }
  for (const folder of options.folders ?? ['docs']) {
    const clean = folder.replace(/^\.\//, '').replace(/\/+$/, '');
    if (isFolder(join(root, clean))) {
      for (const path of markdownFiles(root, clean)) {
        queue.push([path, 'folder']);
      }
    } else if (options.folders !== undefined) {
      diagnostics.push({
        source: DIAGNOSTIC_SOURCE.RESOURCE,
        code: 'missing-folder',
        severity: SEVERITY.WARNING,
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
        (each) => translationFiles(each, locale).includes(path) && isLocalFile(each),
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
          severity: SEVERITY.WARNING,
          message: `The link "${link.href}" leaves the workspace, so the site cannot have it.`,
          file: path,
          line,
        });
      } else if (!exists(target)) {
        diagnostics.push({
          source,
          code: 'broken-link',
          severity: SEVERITY.WARNING,
          message: `The link "${link.href}" goes to a file that does not exist.`,
          file: path,
          line,
        });
      } else if (!isLocalFile(target)) {
        // A folder: the site has no page for it, so the link stays as written.
      } else if (examples.has(target)) {
        // An example file: the site links to the page that shows its examples.
      } else if (isMarkdown(target)) {
        queue.push([target, 'link']);
      } else if (link.kind === ADDRESS_KIND.LINK && CODE_FILE.test(target)) {
        // A link to source code: the site links to the page of its module, so it is no asset.
      } else if (isSecretFile(target)) {
        diagnostics.push({
          source,
          code: 'secret-file',
          severity: SEVERITY.ERROR,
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
    const front = splitFrontMatter(readText(join(root, path)));
    if (front.problem !== undefined) {
      diagnostics.push({
        source: DIAGNOSTIC_SOURCE.RESOURCE,
        code: 'front-matter',
        severity: SEVERITY.WARNING,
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
        (file) => isLocalFile(file) && !excluded.some((pattern) => pattern.test(file)),
      );
      const file = files[0];
      if (file === undefined) {
        continue;
      }
      const warn = (code: string, message: string): void => {
        diagnostics.push({
          source: DIAGNOSTIC_SOURCE.RESOURCE,
          code,
          severity: SEVERITY.WARNING,
          message,
          file,
          line: 1,
        });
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
    if (path.startsWith('..') || !isLocalFile(path) || isSecretFile(path)) {
      diagnostics.push({
        source: DIAGNOSTIC_SOURCE.RESOURCE,
        code: 'missing-landing',
        severity: SEVERITY.ERROR,
        message: `The landing page "${named}" is not a file of the workspace.`,
      });
      return undefined;
    }
    const format = isMarkdown(path) ? 'markdown' : 'html';
    const read = (file: string): ILandingText => {
      const front =
        format === 'markdown' ? readFront(file) : { body: readText(join(root, file)), bodyLine: 1 };
      const scan = format === 'markdown' ? markdownLinks(front.body) : htmlLinks(front.body);
      follow(file, front.bodyLine, scan, projectOf(projects, file));
      return { path: file, body: front.body };
    };
    const translations: Record<string, ILandingText> = {};
    for (const locale of locales) {
      const file = translationFiles(path, locale).find(isLocalFile);
      if (file !== undefined) {
        translations[locale] = read(file);
      }
    }
    return { ...read(path), format, translations };
  };

  for (const path of examples) {
    const front = splitFrontMatter(readText(join(root, path)));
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
      ] ?? RESOURCE_TYPE.DOCUMENT;
    if (typeof named === 'string' && isResourceType(named)) {
      type = named;
    } else if (named !== undefined) {
      diagnostics.push({
        source: DIAGNOSTIC_SOURCE.RESOURCE,
        code: 'unknown-type',
        severity: SEVERITY.WARNING,
        message: `The type ${JSON.stringify(named)} is not a layout. Use one of: ${RESOURCE_TYPES.join(', ')}.`,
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
