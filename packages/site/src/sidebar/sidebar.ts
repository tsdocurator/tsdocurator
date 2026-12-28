/**
 * @fileoverview
 * @summary The left panel of a page: the modules and the symbols.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  MODULE_KIND,
  SYMBOL_KIND,
  PROJECT_STATUS,
  type IProjectModel,
  type IViewNode,
} from '@tsdocurator/core/model';

import { currentAttribute, escapeHtml, escapeUrl } from '../html/index.ts';
import type { IShell } from '../layout/layout.types.ts';
import { moduleLabel, moduleTrail, moduleTree } from '../module-tree/index.ts';
import { EXPORT_GROUPS, groupKindOf, icon, moduleKindOf } from '../page-context/index.ts';
import type { IPageRegion } from '../page-writer/page-writer.types.ts';
import type { ISiteContext } from '../site.types.ts';
import { relativeUrl } from '../urls/index.ts';
import { NAME_ORDER } from './sidebar.const.ts';

/**
 * @summary Writes the sidebar: the overview and the symbols of a module by kind, or the packages.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML of the sidebar content.
 */
export function sidebarHtml(site: ISiteContext, shell: IShell): string {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const page = shell.module === undefined ? undefined : site.plan.modules.get(shell.module);
  let html = '';
  if (page === undefined) {
    const items = site.model.projects
      .filter((project) => project.status === PROJECT_STATUS.DOCUMENTED)
      .map(
        (project) =>
          `<li><a href="${url(site.plan.projectPath(project))}">${icon('package', true)}<span>${escapeHtml(project.info.name)}</span></a></li>`,
      )
      .join('');
    html += `<section class="tdc-side-group"><h2>${icon('packages')}<span>${site.i18n.t('nav.packages')}</span></h2><ul class="tdc-side-list">${items}</ul></section>`;
  } else {
    const here = currentAttribute(page.path === shell.path);
    html += `<a class="tdc-side-overview" href="${url(page.path)}"${here}>${icon('overview')}<span>${site.i18n.t('nav.overview')}</span></a>`;
    for (const [, label, groupIcon, kinds] of EXPORT_GROUPS) {
      const group = page.exports
        .filter(({ symbol }) => kinds.includes(groupKindOf(symbol)))
        .sort((a, b) => NAME_ORDER.compare(a.name, b.name));
      if (group.length === 0) {
        continue;
      }
      const items = group
        .map(({ name, symbol }) => {
          const target = site.plan.symbols.get(symbol.id);
          const current = currentAttribute(symbol.id === shell.symbol);
          const inner = `${icon(symbol.kind, true)}<span>${escapeHtml(name)}</span>`;
          return `<li>${target === undefined ? inner : `<a href="${url(target.path)}"${current}>${inner}</a>`}</li>`;
        })
        .join('');
      html += `<section class="tdc-side-group"><h2>${icon(groupIcon)}<span>${site.i18n.t(label)}</span></h2><ul class="tdc-side-list">${items}</ul></section>`;
    }
  }
  if (shell.project !== undefined) {
    html += `<div class="tdc-side-tree" id="tdc-tree" data-project="${escapeHtml(shell.project.info.name)}" hidden></div>`;
  }
  return html;
}

/**
 * @summary Writes the module tree of a project for the module dropdown: the entry points, and the barrels and namespaces under each, as nested lists. The tree of an application has its folders.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @param {IProjectModel} project The project.
 * @param {readonly IViewNode[]} nodes The nodes.
 * @param {IViewNode} [above] The node above them. Not there for the nodes at the top.
 * @returns {string} The HTML of the list items.
 */
function moduleTreeHtml(
  site: ISiteContext,
  shell: IShell,
  project: IProjectModel,
  nodes: readonly IViewNode[],
  above?: IViewNode,
): string {
  return nodes
    .map((node) => {
      const page = site.plan.modules.get(node.module);
      const label = moduleLabel(project, node, above);
      const current = currentAttribute(node.module === shell.module);
      const text = `${moduleIcon(project, node)}<span>${escapeHtml(label)}</span>`;
      const link =
        page === undefined
          ? `<span class="tdc-tree-label">${text}</span>`
          : `<a href="${escapeUrl(relativeUrl(shell.path, page.path))}"${current} title="${escapeHtml(node.module)}">${text}</a>`;
      if (node.children.length === 0) {
        return `<li>${link}</li>`;
      }
      // A branch opens when it holds the current module, so the reader sees where the page is.
      // The toggle is its own control beside the link: a link in a summary is a nested control.
      const open = moduleTrail([node], shell.module).length > 0 ? ' open' : '';
      return `<li class="tdc-branch">${link}<details${open}><summary><span class="tdc-visually-hidden">${site.i18n.t('nav.showUnder', { name: label })}</span></summary><ul>${moduleTreeHtml(site, shell, project, node.children, node)}</ul></details></li>`;
    })
    .join('');
}

/**
 * @summary Writes the icon of a module in a list: a namespace, a folder, or a module of its language.
 * @param {IProjectModel} project The project.
 * @param {IViewNode} node The node of the module.
 * @returns {string} The HTML.
 */
export function moduleIcon(project: IProjectModel, node: IViewNode): string {
  const record = project.tree?.modules[node.module];
  return icon(
    node.namespace !== undefined
      ? SYMBOL_KIND.NAMESPACE
      : record?.kind === MODULE_KIND.DIRECTORY
        ? 'modules'
        : moduleKindOf(record?.file),
    true,
  );
}

/**
 * @summary Writes the name on a dropdown of the bar, in two parts when it has a `/`.
 *
 * @description
 * On a phone with little room, the style sheet makes the first part shorter, and then the second one.
 * So `@scope/core` shows as `@sc…/core`, because all packages of a project can have the same scope.
 *
 * @param {string} name The name of a package or of a module.
 * @returns {string} The HTML.
 */
function currentHtml(name: string): string {
  const end = Math.max(0, name.lastIndexOf('/'));
  const folder =
    end === 0 ? '' : `<span class="tdc-more-folder">${escapeHtml(name.slice(0, end))}</span>`;
  return `<span class="tdc-more-current">${folder}<span class="tdc-more-name">${escapeHtml(name.slice(end))}</span></span>`;
}

/**
 * @summary Writes one section of the package bar: the tabs that fit, and a dropdown with every item.
 *
 * @description
 * The tabs never scroll and never push the other section away: each section takes at most
 * half of the bar. The base script hides the tabs that do not fit and shows their number
 * on the dropdown. The dropdown always lists every item, so with no script every item is
 * still one click away. On a phone, only the dropdown shows, with the current item as its
 * label.
 *
 * @param {string} kind `packages` or `modules`: the class and the icon of the section.
 * @param {string} label The HTML of the text of the section, for example `Packages`.
 * @param {string} all The HTML of the name of the dropdown, for screen readers, for example `All packages`.
 * @param {string} tabs The HTML of the tab items.
 * @param {string} menu The HTML of the dropdown items.
 * @param {string} current The name of the current item, for the label on a phone, or `''`.
 * @returns {string} The HTML.
 */
function barSectionHtml(
  kind: 'packages' | 'modules',
  label: string,
  all: string,
  tabs: string,
  menu: string,
  current: string,
): string {
  const title = `<span class="tdc-bar-label">${icon(kind)}${label}</span>`;
  return `<div class="tdc-bar-section tdc-${kind}">
${kind === 'packages' ? title : ''}<ul class="tdc-tabs">${tabs}</ul>
<details class="tdc-more"><summary>${current === '' ? '' : currentHtml(current)}<span class="tdc-visually-hidden">${all}</span><span class="tdc-more-count" hidden></span>${icon('choose', true)}</summary>
<div class="tdc-more-menu"><ul class="tdc-more-list${kind === 'modules' ? ' tdc-tree-list' : ''}">${menu}</ul></div>
</details>
${kind === 'modules' ? title : ''}</div>`;
}

/**
 * @summary Writes the package bar: the documented packages, then the modules of the current package.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML of the bar.
 */
export function barRegion(site: ISiteContext, shell: IShell): IPageRegion {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const projects = site.model.projects.filter(
    (project) => project.status === PROJECT_STATUS.DOCUMENTED,
  );
  const packageItem = (project: IProjectModel, withIcon: boolean): string => {
    const current = currentAttribute(project.info.name === shell.project?.info.name, 'true');
    const text = `${withIcon ? icon('package', true) : ''}<span>${escapeHtml(project.info.name)}</span>`;
    return `<li><a href="${url(site.plan.projectPath(project))}"${current}>${text}</a></li>`;
  };
  const packages = barSectionHtml(
    'packages',
    site.i18n.t('nav.packages'),
    site.i18n.t('nav.allPackages'),
    projects.map((project) => packageItem(project, false)).join(''),
    projects.map((project) => packageItem(project, true)).join(''),
    shell.project?.info.name ?? '',
  );
  const project = shell.project;
  const entries = project === undefined ? [] : moduleTree(project);
  const tabs = entries
    .map((node) => {
      const page = project === undefined ? undefined : site.plan.modules.get(node.module);
      const current = currentAttribute(moduleTrail([node], shell.module).length > 0, 'true');
      return page === undefined || project === undefined
        ? ''
        : `<li><a href="${url(page.path)}"${current} title="${escapeHtml(node.module)}">${escapeHtml(moduleLabel(project, node))}</a></li>`;
    })
    .join('');
  const trail = moduleTrail(entries, shell.module);
  const here = trail.at(-1);
  const modules =
    project === undefined || entries.length === 0
      ? ''
      : barSectionHtml(
          'modules',
          site.i18n.t('nav.modules'),
          site.i18n.t('nav.allModules'),
          tabs,
          moduleTreeHtml(site, shell, project, entries),
          here === undefined ? '' : moduleLabel(project, here, trail.at(-2)),
        );
  return {
    label: site.i18n.text('nav.packagesAndModules'),
    html: `\n${packages}\n${modules}\n`,
  };
}
