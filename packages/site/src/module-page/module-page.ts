/**
 * @fileoverview
 * @summary The page of a module: its overview, its symbols, its modules and its examples.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IProjectModel, IViewNode } from '@tsdocurator/core/model';

import { badgesHtml, blocksHtml, deprecatedHtml, sinceOf } from '../doc-blocks/index.ts';
import { examplesSection } from '../examples/index.ts';
import { escapeHtml, escapeUrl } from '../html/index.ts';
import { layout, titleHtml } from '../layout/index.ts';
import type { ICrumb, ITocEntry } from '../layout/layout.types.ts';
import { moduleLabel, moduleTitle, moduleTrail, moduleTree } from '../module-tree/index.ts';
import {
  EXPORT_GROUPS,
  docFileOf,
  docOf,
  groupKindOf,
  icon,
  renderContext,
} from '../page-context/index.ts';
import type { IModulePage } from '../plan/plan.types.ts';
import { descriptionHtml, shortSummaryHtml, summaryHtml } from '../render-doc/index.ts';
import { moduleIcon } from '../sidebar/index.ts';
import type { ISiteContext } from '../site.types.ts';
import { relativeUrl } from '../urls/index.ts';

/**
 * @summary Writes a section that the reader can fold: an open `<details>` with the title as its summary.
 * @description
 * The sections start open, so the page reads as before and every anchor works. The base
 * script opens a folded section when a link points into it.
 * @param {string} id The id of the section, for "On this page".
 * @param {string} title The HTML of the title, already escaped.
 * @param {string} body The HTML of the content.
 * @returns {string} The HTML.
 */
function accordionHtml(id: string, title: string, body: string): string {
  return `<details class="tdc-accordion" id="${escapeHtml(id)}" open><summary><h2 class="tdc-section-title">${title}</h2></summary>${body}</details>`;
}

/**
 * @summary Writes the page of a module: its overview, the barrels it reaches, and the symbols that it exports, by kind.
 *
 * @description
 * The page of the root entry point of a project is also the project page, so it lists the
 * other entry points of the project too. A project with no root entry point gets a page
 * with only that list. The page of an application lists the modules of its folders.
 *
 * A symbol has one page, in the module that a user imports it from. The other modules that
 * export it, such as the barrel of its folder, list it with a link to that page.
 *
 * @example
 * Example 1: Write a module page
 * ```ts
 * files.set(page.path, modulePage(site, '@fx/lib/collections', page));
 * ```
 *
 * @example
 * Example 2: The page of a project with no root entry point
 * ```ts
 * modulePage(site, '@fx/lib-flat', { path, project, symbols: [], exports: [] });
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {string} id The module id.
 * @param {IModulePage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function modulePage(site: ISiteContext, id: string, page: IModulePage): string {
  const { project, record, path } = page;
  const toc: ITocEntry[] = [];
  const url = (to: string): string => escapeUrl(relativeUrl(path, to));
  const parts: string[] = [];
  const isProjectPage = id === project.info.name;
  const t = site.i18n.t;
  const overview = site.i18n.text('section.overview');
  const moduleDoc = site.i18n.doc(record?.doc, `mod:${id}`);
  if (record?.doc !== undefined) {
    const file =
      record.file === undefined
        ? ''
        : project.info.dir === ''
          ? record.file
          : `${project.info.dir}/${record.file}`;
    const context = renderContext(site, path, file);
    parts.push(
      `<section id="overview">${deprecatedHtml(site, moduleDoc, context)}<div class="tdc-summary">${summaryHtml(moduleDoc, context)}</div>${descriptionHtml(moduleDoc, context)}${blocksHtml(site, path, moduleDoc, context)}</section>`,
    );
    toc.push({ id: 'overview', label: overview });
  } else if (isProjectPage && project.info.manifest.description !== undefined) {
    parts.push(
      `<section id="overview"><div class="tdc-summary"><p>${escapeHtml(project.info.manifest.description)}</p></div></section>`,
    );
    toc.push({ id: 'overview', label: overview });
  }
  const tree = moduleTree(project);
  const trail = moduleTrail(tree, id);
  const node = trail.at(-1);
  // An application has no entry points: its page lists its modules.
  const hasEntries = (project.tree?.imports ?? []).length > 0;
  const lists: ReadonlyArray<
    readonly [id: string, label: string, nodes: readonly IViewNode[], above: IViewNode | undefined]
  > = [
    [
      'entry-points',
      'section.entryPoints',
      isProjectPage && hasEntries ? tree.filter((entry) => entry.module !== id) : [],
      undefined,
    ],
    [
      'modules',
      'section.modules',
      node === undefined ? (isProjectPage && !hasEntries ? tree : []) : node.children,
      node,
    ],
  ];
  for (const [listId, label, nodes, above] of lists) {
    if (nodes.length > 0) {
      parts.push(
        accordionHtml(
          listId,
          `${icon('modules')}${t(label)}`,
          moduleListHtml(site, path, project, nodes, above),
        ),
      );
      toc.push({ id: listId, label: site.i18n.text(label) });
    }
  }
  for (const [groupId, label, groupIcon, kinds] of EXPORT_GROUPS) {
    const group = page.exports.filter(({ symbol }) => kinds.includes(groupKindOf(symbol)));
    if (group.length === 0) {
      continue;
    }
    toc.push({ id: groupId, label: site.i18n.text(label) });
    const rows = group.map(({ name: exported, symbol }) => {
      const target = site.plan.symbols.get(symbol.id);
      const name = `${icon(symbol.kind, true)}<code>${escapeHtml(exported)}</code>`;
      const summary = shortSummaryHtml(
        docOf(site, symbol),
        renderContext(site, path, docFileOf(site, symbol)),
      );
      return `<li>${target === undefined ? `<span>${name}</span>` : `<a href="${url(target.path)}">${name}</a>`}${summary}</li>`;
    });
    parts.push(
      accordionHtml(
        groupId,
        `${icon(groupIcon)}${t(label)}`,
        `<ul class="tdc-exports">${rows.join('')}</ul>`,
      ),
    );
  }
  const examples = examplesSection(site, id, path);
  if (examples !== undefined) {
    parts.push(
      accordionHtml('examples', `${icon('examples')}${t('section.examples')}`, examples.html),
    );
    toc.push(examples.toc);
  }
  const title = moduleTitle(project, id);
  // The way from the package to the module. The page of the package is the first step already.
  const steps = trail.flatMap((each, index): ICrumb[] => {
    const at = site.plan.modules.get(each.module)?.path;
    const label =
      index === 0
        ? moduleTitle(project, each.module)
        : moduleLabel(project, each, trail[index - 1]);
    return each.module === project.info.name
      ? []
      : [{ label, ...(at === undefined ? {} : { path: at }) }];
  });
  const since = sinceOf(record?.doc);
  const badges = badgesHtml(site, {
    modifiers: [],
    ...(record?.doc === undefined ? {} : { doc: record.doc }),
    ...(since === undefined ? {} : { since }),
  });
  const kindIcon = isProjectPage
    ? 'package'
    : record?.file?.endsWith('.js') === true
      ? 'module-js'
      : 'module-ts';
  return layout(site, {
    path,
    title,
    project,
    module: id,
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      ...(isProjectPage
        ? [{ label: project.info.name }]
        : [
            { label: project.info.name, path: site.plan.projectPath(project) },
            ...(steps.length === 0 ? [{ label: title }] : steps),
          ]),
    ],
    main: `<article class="tdc-module" data-kind="${escapeHtml(record?.kind ?? 'project')}">
<header class="tdc-module-header"><p class="tdc-kind">${isProjectPage ? t('role.package', { role: project.info.role }) : t(`kind.${record?.kind ?? 'module-ts'}`)}</p>${titleHtml([kindIcon], escapeHtml(title), badges)}</header>
${parts.join('\n')}
</article>`,
    toc,
    news: isProjectPage,
  });
}

/**
 * @summary Writes a list of modules, each with a link to its page and the summary of its file overview.
 * @param {ISiteContext} site The site.
 * @param {string} path The path of the page that has the list.
 * @param {IProjectModel} project The project of the modules.
 * @param {readonly IViewNode[]} nodes The nodes of the modules.
 * @param {IViewNode} [above] The node of the page, for the short names of the modules under it.
 * @returns {string} The HTML.
 */
function moduleListHtml(
  site: ISiteContext,
  path: string,
  project: IProjectModel,
  nodes: readonly IViewNode[],
  above?: IViewNode,
): string {
  const items = nodes.map((node) => {
    const target = site.plan.modules.get(node.module);
    const record = project.tree?.modules[node.module];
    const label =
      above === undefined ? moduleTitle(project, node.module) : moduleLabel(project, node, above);
    const name = `${moduleIcon(project, node)}<code>${escapeHtml(label)}</code>`;
    if (target === undefined) {
      // A folder of an application: the modules under it are one level down.
      const inner = moduleListHtml(site, path, project, node.children, node);
      return `<li><span>${name}</span>${inner}</li>`;
    }
    const file = `${project.info.dir === '' ? '' : `${project.info.dir}/`}${record?.file ?? ''}`;
    const summary = shortSummaryHtml(
      site.i18n.doc(record?.doc, `mod:${node.module}`),
      renderContext(site, path, file),
    );
    return `<li><a href="${escapeUrl(relativeUrl(path, target.path))}">${name}</a>${summary}</li>`;
  });
  return `<ul class="tdc-exports">${items.join('')}</ul>`;
}
