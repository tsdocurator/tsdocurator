/**
 * @fileoverview
 * @summary The page of a symbol: a class, an interface, a function, a type or a variable.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { TAG, type IBlockTagNode, type IDocComment } from '@tsdocurator/core/doctree';
import {
  MODIFIER,
  SYMBOL_KIND,
  type IDocSymbol,
  type ILinkTarget,
  type TSymbolRef,
} from '@tsdocurator/core/model';

import { badgesHtml, blocksHtml, deprecatedHtml } from '../doc-blocks/index.ts';
import { escapeHtml, escapeUrl } from '../html/index.ts';
import { layout, titleHtml } from '../layout/index.ts';
import type { ITocEntry } from '../layout/layout.types.ts';
import {
  docFileOf,
  docOf,
  heritageLinkHtml,
  hrefOf,
  icon,
  renderContext,
} from '../page-context/index.ts';
import { isPrivate } from '../plan/index.ts';
import type { ISymbolPage } from '../plan/plan.types.ts';
import type { IHeritageLink } from '../relations/relations.types.ts';
import { blocksOf, descriptionHtml, inlineHtml, summaryHtml } from '../render-doc/index.ts';
import type { IRenderContext } from '../render-doc/render-doc.types.ts';
import { signaturesHtml } from '../signature/index.ts';
import type { ISiteContext } from '../site.types.ts';
import { anchorFor, relativeUrl } from '../urls/index.ts';
import { MEMBER_GROUPS } from './symbol-page.const.ts';
import { memberLabel } from './symbol-page.utils.ts';

/**
 * @summary Writes the details of a symbol: deprecation, summary, description, signatures, parameters, returns, throws, examples and see-also.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol.
 * @param {boolean} [lead] `true` for the symbol of the page: the summary comes first, in large text, as in the deck. Default: `false`.
 * @returns {string} The HTML.
 */
function detailsHtml(site: ISiteContext, path: string, symbol: IDocSymbol, lead = false): string {
  const context = renderContext(site, path, docFileOf(site, symbol));
  const doc = docOf(site, symbol);
  const t = site.i18n.t;
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const parts: string[] = [];
  const signatures = signaturesHtml(symbol, href);
  const hasOwnDocs =
    signatures.length > 1 && symbol.signatures?.some((signature) => signature.doc !== undefined);
  if (hasOwnDocs !== true) {
    parts.push(deprecatedHtml(site, doc, context));
  }
  if (lead) {
    const summary = summaryHtml(doc, context);
    parts.push(summary === '' ? '' : `<div class="tdc-summary">${summary}</div>`);
  }
  if (hasOwnDocs === true) {
    // Each overload has its own comment. An overload with no comment shows its signature.
    symbol.signatures?.forEach((signature, index) => {
      const own = docOf(site, symbol, index);
      const place = renderContext(site, path, signature.source.file);
      const names = signature.parameters.map((parameter) => parameter.name);
      parts.push(
        `<div class="tdc-overload"><pre class="tdc-signature" tabindex="0"><code>${signatures[index] ?? ''}</code></pre>`,
        deprecatedHtml(site, own, place),
        summaryHtml(own, place),
        descriptionHtml(own, place),
        parametersHtml(site, own, names, place),
        blocksHtml(site, path, own, place),
        '</div>',
      );
    });
  } else {
    parts.push(
      signatures
        .map(
          (signature) => `<pre class="tdc-signature" tabindex="0"><code>${signature}</code></pre>`,
        )
        .join(''),
    );
    parts.push(lead ? '' : summaryHtml(doc, context));
    parts.push(descriptionHtml(doc, context));
    parts.push(
      parametersHtml(
        site,
        doc,
        symbol.signatures?.[0]?.parameters.map((parameter) => parameter.name) ?? [],
        context,
      ),
      blocksHtml(site, path, doc, context),
    );
  }
  if (symbol.decorators.length > 0) {
    const items = symbol.decorators.map((decorator) => {
      const url = decorator.target === undefined ? undefined : href({ ref: decorator.target });
      const name = `@${escapeHtml(decorator.name)}`;
      const args =
        decorator.arguments.length === 0
          ? ''
          : `(${decorator.arguments.map((argument) => escapeHtml(argument.text)).join(', ')})`;
      return `<li><code>${url === undefined ? name : `<a href="${escapeUrl(url)}">${name}</a>`}${args}</code></li>`;
    });
    parts.push(
      `<h4 class="tdc-block-title">${t('doc.decorators')}</h4><ul class="tdc-block-list">${items.join('')}</ul>`,
    );
  }
  if (symbol.inheritedFrom !== undefined) {
    const url = href({ ref: symbol.inheritedFrom });
    const label = `<code>${escapeHtml(symbol.inheritedFrom)}</code>`;
    parts.push(
      `<p class="tdc-inherited">${t('doc.inheritedFrom', {}, { source: url === undefined ? label : `<a href="${escapeUrl(url)}">${label}</a>` })}</p>`,
    );
  }
  return parts.join('');
}

/**
 * @summary Writes the parameter table of a comment, in the order of the parameters.
 * @param {ISiteContext} site The site, for the titles.
 * @param {IDocComment | undefined} doc The comment with the `@param` blocks.
 * @param {readonly string[]} names The parameter names of the signature.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML table, or `''` when no parameter is documented.
 */
function parametersHtml(
  site: ISiteContext,
  doc: IDocComment | undefined,
  names: readonly string[],
  context: IRenderContext,
): string {
  const params = blocksOf(doc, TAG.PARAM);
  if (params.length === 0) {
    return '';
  }
  const ordered = [...params].sort((a, b) => {
    const index = (block: IBlockTagNode): number => {
      const position = names.indexOf(block.parameter?.name.split('.')[0] ?? '');
      return position < 0 ? names.length : position;
    };
    return index(a) - index(b);
  });
  const rows = ordered
    .map(
      (block) =>
        `<tr><th scope="row"><code>${escapeHtml(block.parameter?.name ?? '')}</code></th><td>${inlineHtml(block.content, context)}</td></tr>`,
    )
    .join('');
  const t = site.i18n.t;
  return `<h4 class="tdc-block-title">${t('doc.parameters')}</h4><table class="tdc-params"><thead><tr><th scope="col">${t('doc.name')}</th><th scope="col">${t('doc.description')}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/**
 * @summary Writes the members of a symbol, in groups, each with an anchor.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} top The top-level symbol of the page.
 * @param {IDocSymbol} owner The symbol whose members to write.
 * @param {number} level The heading level of the group titles.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML.
 */
function membersHtml(
  site: ISiteContext,
  path: string,
  top: IDocSymbol,
  owner: IDocSymbol,
  level: number,
  toc: ITocEntry[],
): string {
  const members = (owner.members ?? [])
    .map((ref) => site.model.symbols[ref])
    // As in Javadoc, private members are not part of the API, so the page does not show them.
    .filter((member): member is IDocSymbol => member !== undefined && !isPrivate(member));
  let html = '';
  for (const [id, label, groupIcon, kinds] of MEMBER_GROUPS) {
    const group = members.filter((member) => kinds.includes(member.kind));
    if (group.length === 0) {
      continue;
    }
    const groupId = owner === top ? id : `${anchorFor(owner.id.slice(top.id.length))}-${id}`;
    const children: ITocEntry[] = [];
    html += `<details class="tdc-members tdc-accordion" id="${escapeHtml(groupId)}" open><summary><h${level} class="tdc-section-title">${icon(groupIcon)}${site.i18n.t(label)}</h${level}></summary>`;
    for (const member of group) {
      const anchor = anchorFor(member.id.slice(top.id.length));
      // The members of an object type, such as `commands: { … }`, are under their property.
      const inner: ITocEntry[] = [];
      const innerHtml = membersHtml(site, path, top, member, Math.min(level + 2, 6), inner);
      children.push({
        id: anchor,
        label: memberLabel(member),
        ...(inner.length === 0 ? {} : { children: inner.flatMap((group) => group.children ?? []) }),
      });
      const heading = Math.min(level + 1, 6);
      html += `<section class="tdc-member" id="${escapeHtml(anchor)}" data-kind="${escapeHtml(member.kind)}">`;
      html += `<h${heading} class="tdc-member-name">${icon(member.kind, true)}<code>${escapeHtml(member.name)}</code><a class="tdc-anchor" href="#${escapeUrl(anchor)}" aria-label="${site.i18n.t('doc.linkTo', { name: member.name })}">#</a>${sourceLinkHtml(site, member)}</h${heading}>${badgesHtml(site, member)}`;
      html += detailsHtml(site, path, member);
      html += innerHtml;
      html += '</section>';
    }
    html += '</details>';
    toc.push({ id: groupId, label: site.i18n.text(label), children });
  }
  return html;
}

/**
 * @summary Writes links to symbols by reference, with the kind icon of each, sorted by name.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {readonly TSymbolRef[]} refs The symbol references.
 * @returns {string} The HTML of the list items.
 */
function symbolLinksHtml(site: ISiteContext, path: string, refs: readonly TSymbolRef[]): string {
  return refs
    .flatMap((ref) => {
      const symbol = site.model.symbols[ref];
      const target = site.plan.pathOf({ ref });
      return symbol === undefined || target === undefined ? [] : [{ symbol, target }];
    })
    .sort((a, b) => a.symbol.page.name.localeCompare(b.symbol.page.name))
    .map(
      ({ symbol, target }) =>
        `<li><a href="${escapeUrl(relativeUrl(path, target))}">${icon(symbol.kind, true)}<code>${escapeHtml(symbol.page.name)}</code></a></li>`,
    )
    .join('');
}

/**
 * @summary Writes the hierarchy of a class or an interface, as in Javadoc: its bases, its interfaces, its subtypes and its implementers.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML, or `''` when the symbol has no relations.
 */
function hierarchyHtml(
  site: ISiteContext,
  path: string,
  symbol: IDocSymbol,
  toc: ITocEntry[],
): string {
  const relations = site.relations;
  const rows: string[] = [];
  const bases = relations.extends.get(symbol.id) ?? [];
  if (bases.length > 0) {
    let items: string[];
    if (symbol.kind === SYMBOL_KIND.CLASS) {
      // Follow the base classes up, so the reader sees the whole chain, as in Javadoc.
      items = [];
      const visited = new Set<TSymbolRef>([symbol.id]);
      let base: IHeritageLink | undefined = bases[0];
      while (base !== undefined) {
        items.push(heritageLinkHtml(site, path, base));
        if (base.ref === undefined || visited.has(base.ref)) {
          break;
        }
        visited.add(base.ref);
        base = relations.extends.get(base.ref)?.[0];
      }
    } else {
      items = bases.map((each) => heritageLinkHtml(site, path, each));
    }
    const label = site.i18n.t(
      symbol.kind === SYMBOL_KIND.CLASS ? 'hierarchy.superclasses' : 'hierarchy.extends',
    );
    rows.push(`<dt>${label}</dt><dd>${items.join(', ')}</dd>`);
  }
  const interfaces = relations.implements.get(symbol.id) ?? [];
  if (interfaces.length > 0) {
    const items = interfaces.map((each) => heritageLinkHtml(site, path, each));
    rows.push(`<dt>${site.i18n.t('hierarchy.implements')}</dt><dd>${items.join(', ')}</dd>`);
  }
  const subtypes = relations.subtypes.get(symbol.id) ?? [];
  if (subtypes.length > 0) {
    const label = site.i18n.t(
      symbol.kind === SYMBOL_KIND.CLASS ? 'hierarchy.subclasses' : 'hierarchy.subinterfaces',
    );
    rows.push(
      `<dt>${label}</dt><dd><ul class="tdc-inline-list">${symbolLinksHtml(site, path, subtypes)}</ul></dd>`,
    );
  }
  const implementers = relations.implementers.get(symbol.id) ?? [];
  if (implementers.length > 0) {
    rows.push(
      `<dt>${site.i18n.t('hierarchy.implementers')}</dt><dd><ul class="tdc-inline-list">${symbolLinksHtml(site, path, implementers)}</ul></dd>`,
    );
  }
  if (rows.length === 0) {
    return '';
  }
  toc.push({ id: 'hierarchy', label: site.i18n.text('section.hierarchy') });
  return `<section id="hierarchy"><h2 class="tdc-section-title">${icon('hierarchy')}${site.i18n.t('section.hierarchy')}</h2><dl class="tdc-facts">${rows.join('')}</dl></section>`;
}

/**
 * @summary Writes the members that a class or an interface has from its bases, as in Javadoc: a list of links for each base.
 * @description
 * The nearest base comes first, and a member that is declared again is not in the list. A base
 * with no page, such as `Error` of JavaScript, is in the hierarchy only.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML, or `''` when nothing is inherited.
 */
function inheritedHtml(
  site: ISiteContext,
  path: string,
  symbol: IDocSymbol,
  toc: ITocEntry[],
): string {
  const { model, relations, plan, i18n } = site;
  const keyOf = (member: IDocSymbol): string =>
    `${member.modifiers.includes(MODIFIER.STATIC) ? '.' : '#'}${member.name}`;
  const membersOf = (owner: IDocSymbol | undefined): IDocSymbol[] =>
    (owner?.members ?? []).flatMap((ref) => model.symbols[ref] ?? []);
  const known = new Set(membersOf(symbol).map(keyOf));
  const visited = new Set<TSymbolRef>([symbol.id]);
  const bases = [...(relations.extends.get(symbol.id) ?? [])];
  const rows: string[] = [];
  // The list grows while the loop reads it: the bases of a base come after it.
  for (const base of bases) {
    if (base.ref === undefined || visited.has(base.ref)) {
      continue;
    }
    visited.add(base.ref);
    bases.push(...(relations.extends.get(base.ref) ?? []));
    const members = membersOf(model.symbols[base.ref])
      .filter(
        (member) =>
          member.kind !== SYMBOL_KIND.CONSTRUCTOR &&
          !isPrivate(member) &&
          !known.has(keyOf(member)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const items = members.flatMap((member) => {
      known.add(keyOf(member));
      const target = plan.pathOf({ ref: member.id });
      return target === undefined
        ? []
        : [
            `<li><a href="${escapeUrl(relativeUrl(path, target))}">${icon(member.kind, true)}<code>${escapeHtml(member.name)}</code></a></li>`,
          ];
    });
    if (items.length > 0) {
      const from = i18n.t('inherited.from', {}, { name: heritageLinkHtml(site, path, base) });
      rows.push(`<dt>${from}</dt><dd><ul class="tdc-inline-list">${items.join('')}</ul></dd>`);
    }
  }
  if (rows.length === 0) {
    return '';
  }
  toc.push({ id: 'inherited', label: i18n.text('section.inherited') });
  return `<section id="inherited"><h2 class="tdc-section-title">${icon('hierarchy')}${i18n.t('section.inherited')}</h2><dl class="tdc-facts tdc-facts-wide">${rows.join('')}</dl></section>`;
}

/**
 * @summary Writes the place of a symbol in the source: a link to the repository when the site has its address.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The HTML.
 */
function sourceHtml(site: ISiteContext, symbol: IDocSymbol): string {
  const { file, line } = symbol.source;
  const place = `<code>${escapeHtml(file)}:${line}</code>`;
  const url = site.sourceUrl?.(file, line);
  return url === undefined ? place : `<a href="${escapeUrl(url)}" rel="noopener">${place}</a>`;
}

/**
 * @summary Writes the link from the heading of a member to its line in the repository.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} member The member.
 * @returns {string} The HTML, or `''` for a site with no address of the repository.
 */
function sourceLinkHtml(site: ISiteContext, member: IDocSymbol): string {
  const url = site.sourceUrl?.(member.source.file, member.source.line);
  const label = site.i18n.t('doc.sourceOf', { name: member.name });
  return url === undefined
    ? ''
    : `<a class="tdc-source-link" href="${escapeUrl(url)}" rel="noopener" aria-label="${label}" title="${label}">${icon('repository', true)}</a>`;
}

/**
 * @summary Writes what comes after the name in the heading of a page: the badges, then the link to the line in the repository.
 * @description
 * The link looks like a badge, and it is the last one of the stack. So no badge covers a part of it.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @returns {string} The HTML. A site with no address of the repository has only the badges.
 */
function headingMarksHtml(site: ISiteContext, symbol: IDocSymbol): string {
  const badges = badgesHtml(site, symbol);
  const url = site.sourceUrl?.(symbol.source.file, symbol.source.line);
  if (url === undefined) {
    return badges;
  }
  const label = site.i18n.t('doc.sourceOf', { name: symbol.page.name });
  return `<div class="tdc-title-marks">${badges}<a class="tdc-badge" data-badge="source" href="${escapeUrl(url)}" rel="noopener" title="${label}">${icon('repository', true)}<span class="tdc-badge-text">${label}</span></a></div>`;
}

/**
 * @summary Writes the link to the "Use" page of a symbol, when other symbols use it.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML, or `''` when nothing uses the symbol.
 */
function usesLinkHtml(
  site: ISiteContext,
  path: string,
  symbol: IDocSymbol,
  toc: ITocEntry[],
): string {
  const uses = site.relations.uses.get(symbol.id) ?? [];
  const target = site.plan.usePathOf(symbol.id);
  if (uses.length === 0 || target === undefined) {
    return '';
  }
  toc.push({ id: 'uses', label: site.i18n.text('section.uses') });
  const users = new Set(uses.map((use) => use.by)).size;
  const text = site.i18n.t(
    'uses.link',
    { count: users },
    { name: `<code>${escapeHtml(symbol.page.name)}</code>` },
  );
  return `<section id="uses"><h2 class="tdc-section-title">${icon('uses')}${site.i18n.t('section.uses')}</h2><p><a href="${escapeUrl(relativeUrl(path, target))}">${text}</a></p></section>`;
}

/**
 * @summary Writes the page of a top-level symbol and its members.
 *
 * @description
 * The page has the kind, and the title row with the icon, the name, the badges and the link to the
 * source. A generic symbol also has the icon of a type parameter. Then come the details of the symbol, the other places that
 * export it, and its place in the source. The members are in groups: constructors, properties,
 * accessors, methods, and the members of an enum or a namespace. The sidebar shows the symbols of
 * the same module and marks this one.
 *
 * @example
 * Example 1: Write a class page
 * ```ts
 * files.set(page.path, symbolPage(site, page));
 * ```
 *
 * @example
 * Example 2: The anchor of a member on the page
 * ```ts
 * // ...PriorityQueue.html#peek
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {ISymbolPage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function symbolPage(site: ISiteContext, page: ISymbolPage): string {
  const { symbol, path } = page;
  const modulePage = site.plan.modules.get(page.module);
  const project = modulePage?.project;
  const t = site.i18n.t;
  const toc: ITocEntry[] = [{ id: 'overview', label: site.i18n.text('section.overview') }];
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const also = (project?.tree?.canonical[symbol.id]?.alsoExportedFrom ?? []).map((place) => {
    const url = href({ module: place.module });
    const label = t(
      'doc.exportedAs',
      {},
      {
        module: `<code>${escapeHtml(place.module)}</code>`,
        name: `<code>${escapeHtml(place.name)}</code>`,
      },
    );
    return `<li>${url === undefined ? label : `<a href="${escapeUrl(url)}">${label}</a>`}</li>`;
  });
  const typeParameters = symbol.typeParameters ?? [];
  const generic =
    typeParameters.length === 0
      ? ''
      : `&lt;${typeParameters.map((parameter) => escapeHtml(parameter.name)).join(', ')}&gt;`;
  const icons = typeParameters.length === 0 ? [symbol.kind] : [symbol.kind, 'type-parameter'];
  const main = `<article class="tdc-symbol" data-kind="${escapeHtml(symbol.kind)}">
<header class="tdc-symbol-header" id="overview">
<p class="tdc-kind">${t(`kind.${symbol.kind}`)}</p>
${titleHtml(icons, `${escapeHtml(symbol.page.name)}${generic}`, headingMarksHtml(site, symbol))}
</header>
${detailsHtml(site, path, symbol, true)}
${also.length === 0 ? '' : `<h4 class="tdc-block-title">${t('doc.alsoExportedFrom')}</h4><ul class="tdc-block-list">${also.join('')}</ul>`}
<p class="tdc-source">${t('doc.source', {}, { place: sourceHtml(site, symbol) })}</p>
${hierarchyHtml(site, path, symbol, toc)}
${membersHtml(site, path, symbol, symbol, 2, toc)}
${inheritedHtml(site, path, symbol, toc)}
${usesLinkHtml(site, path, symbol, toc)}
</article>`;
  return layout(site, {
    path,
    title: symbol.page.name,
    ...(project === undefined ? {} : { project }),
    module: page.module,
    symbol: symbol.id,
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      ...(project === undefined
        ? []
        : [{ label: project.info.name, path: site.plan.projectPath(project) }]),
      ...(modulePage === undefined || page.module === project?.info.name
        ? []
        : [{ label: page.module, path: modulePage.path }]),
      { label: symbol.page.name },
    ],
    main,
    toc,
    news: true,
  });
}
