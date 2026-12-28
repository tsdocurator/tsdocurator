/**
 * @fileoverview
 * @summary Makes the scripts that hold the data of the pages.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IProjectModel, IViewNode } from '@tsdocurator/core/model';

import type { ITranslator } from '../i18n/i18n.types.ts';
import { builtInMessages } from '../i18n/index.ts';
import { moduleLabel, moduleTitle } from '../module-tree/index.ts';
import { docOf } from '../page-context/index.ts';
import { isPrivate } from '../plan/index.ts';
import type { ISitePlan } from '../plan/plan.types.ts';
import { summaryText } from '../render-doc/index.ts';
import type { ISiteContext } from '../site.types.ts';
import type { INavNode } from './data-scripts.types.ts';

/**
 * @summary Makes the sidebar data of a project from its module tree.
 * @param {ISitePlan} plan The plan.
 * @param {IProjectModel} project The project.
 * @param {readonly IViewNode[]} nodes The nodes of the tree.
 * @param {IViewNode} [above] The node above them. Not there for the nodes at the top.
 * @returns {INavNode[]} The sidebar nodes.
 */
export function navNodes(
  plan: ISitePlan,
  project: IProjectModel,
  nodes: readonly IViewNode[],
  above?: IViewNode,
): INavNode[] {
  const local = (path: string): string => path.slice(plan.prefix.length + 1);
  return nodes.map((node) => {
    const page = plan.modules.get(node.module);
    const symbols = (page?.symbols ?? []).flatMap((symbol): INavNode[] => {
      const path = plan.symbols.get(symbol.id)?.path;
      return path === undefined ? [] : [{ label: symbol.page.name, path: local(path) }];
    });
    const children = [...navNodes(plan, project, node.children, node), ...symbols];
    return {
      label:
        above === undefined ? moduleTitle(project, node.module) : moduleLabel(project, node, above),
      ...(page === undefined ? {} : { path: local(page.path) }),
      ...(children.length === 0 ? {} : { children }),
    };
  });
}

/**
 * @summary Makes the classic script that registers the sidebar data of a project.
 * @description
 * The script works from `file://` too, because it does not use `fetch`. It adds the data
 * to `window.__TDC__.nav`, and the base script reads it there.
 * @param {string} name The name of the project.
 * @param {readonly INavNode[]} nodes The sidebar nodes.
 * @returns {string} The script.
 */
export function navScript(name: string, nodes: readonly INavNode[]): string {
  // `<` is escaped, so a label cannot close a script element when a page inlines the data.
  const json = JSON.stringify(nodes).replace(/</g, '\\u003c');
  return `(window.__TDC__ = window.__TDC__ || {}).nav = window.__TDC__.nav || {};\nwindow.__TDC__.nav[${JSON.stringify(name)}] = ${json};\n`;
}

/**
 * @summary Makes the classic script with the hover-card data of every symbol and member that has a page.
 *
 * @description
 * The script adds `globalThis.__TDC__.cards` for one locale: by output path (with the anchor of a member),
 * the kind, the name, the place and the plain-text summary. The base script loads it the
 * first time the reader points at a link, so pages that need no card do not load it. It is
 * a classic script, so it works from `file://` too.
 *
 * @param {ISiteContext} site The site of one locale: its model, plan and translations.
 * @returns {string} The script.
 */
export function cardsScript(site: ISiteContext): string {
  const { model, plan } = site;
  const cards: Record<
    string,
    readonly [kind: string, name: string, place: string, summary: string]
  > = {};
  for (const symbol of Object.values(model.symbols)) {
    const path = plan.pathOf({ ref: symbol.id });
    if (path === undefined || isPrivate(symbol)) {
      continue;
    }
    const parent = symbol.parent === undefined ? undefined : model.symbols[symbol.parent];
    const generic =
      symbol.typeParameters === undefined || symbol.typeParameters.length === 0
        ? ''
        : `<${symbol.typeParameters.map((parameter) => parameter.name).join(', ')}>`;
    const name =
      parent === undefined ? `${symbol.page.name}${generic}` : `${parent.name}.${symbol.name}`;
    cards[path] = [symbol.kind, name, symbol.page.module, summaryText(docOf(site, symbol))];
  }
  // `<` is escaped, so a summary cannot close a script element when a page inlines the data.
  const json = JSON.stringify(cards).replace(/</g, '\\u003c');
  // globalThis, not window: the search worker loads the cards too.
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).cards = ${json};\n`;
}

/**
 * @summary Lists the UI messages of one part of the site.
 * @param {string} part The start of the keys, for example `playground` or `signIn`.
 * @returns {readonly string[]} The keys, from the English catalog.
 * @internal
 */
export function messageKeys(part: string): readonly string[] {
  return Object.keys(builtInMessages('en') ?? {}).filter((key) => key.startsWith(`${part}.`));
}

/**
 * @summary Makes the classic script with the compiled UI messages that the scripts of a page show.
 * @description
 * The messages are compiled ICU (plain JSON), so the base script formats them with a small
 * renderer, also from `file://` where WebKrnl does not run.
 * @param {ITranslator} i18n The translations of the locale.
 * @param {readonly string[]} keys The keys of the messages.
 * @returns {string} The script.
 */
export function messagesScript(i18n: ITranslator, keys: readonly string[]): string {
  const json = JSON.stringify({
    locale: i18n.locale,
    messages: i18n.compiled(keys),
  }).replace(/</g, '\\u003c');
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).i18n = ${json};\n`;
}

/**
 * @summary Makes a classic script that sets a value of `globalThis.__TDC__`.
 * @param {string} name The name of the value.
 * @param {unknown} value The value, as JSON.
 * @returns {string} The script.
 */
export function dataScript(name: string, value: unknown): string {
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).${name} = ${JSON.stringify(value).replace(/</g, '\\u003c')};\n`;
}
