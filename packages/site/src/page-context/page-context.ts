/**
 * @fileoverview
 * @summary The small parts that each template uses: icons, links and comments.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IDocComment } from '@tsdocurator/core/doctree';
import {
  SYMBOL_KIND,
  type IDocSymbol,
  type ILinkTarget,
  type IProjectModel,
  type TSymbolKind,
} from '@tsdocurator/core/model';
import { resolveLocalLink } from '@tsdocurator/resources';

import { escapeHtml, escapeUrl } from '../html/index.ts';
import type { IHeritageLink } from '../relations/relations.types.ts';
import type { IRenderContext } from '../render-doc/render-doc.types.ts';
import type { ISiteContext } from '../site.types.ts';
import { relativeUrl } from '../urls/index.ts';

/**
 * @summary Writes an icon of the icon map.
 * @param {string} name The icon name, for example `class` or `search`.
 * @param {boolean} [small] `true` for the small size of lists and badges. Default: `false`.
 * @returns {string} The HTML of the icon. It is hidden from screen readers, so the text next to it must say the same.
 * @internal
 */
export function icon(name: string, small = false): string {
  return `<span class="tdc-icon${small ? ' tdc-icon-small' : ''} tdc-i-${escapeHtml(name)}" aria-hidden="true"></span>`;
}

/**
 * @summary Returns the kind that decides the group of a symbol in a list.
 * @description
 * The model has one kind, `object`, for a type alias of an object type and for a constant with an
 * object as its value. A reader looks for the first one in the types and for the other one in the
 * variables.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {TSymbolKind} `variable` for such a constant, and the kind of the symbol for each other symbol.
 * @internal
 */
export function groupKindOf(symbol: IDocSymbol): TSymbolKind {
  return symbol.kind === SYMBOL_KIND.OBJECT && /^(?:(?:const|let|var)\s|default$)/.test(symbol.text)
    ? SYMBOL_KIND.VARIABLE
    : symbol.kind;
}

/**
 * @summary Returns the kind of a module from the extension of its file: JavaScript or TypeScript.
 * @param {string | undefined} file The file, or `undefined` for a module with no file.
 * @returns {TSymbolKind} `module-js` for `.js`, `.mjs`, `.cjs` and `.jsx`. Else `module-ts`.
 * @internal
 */
export function moduleKindOf(file: string | undefined): TSymbolKind {
  return /\.[cm]?jsx?$/.test(file ?? '') ? SYMBOL_KIND.MODULE_JS : SYMBOL_KIND.MODULE_TS;
}

/**
 * @summary Makes the link context of a page, for a comment of a file.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} file The file of the comment, relative to the workspace root.
 * @returns {IRenderContext} The context.
 * @internal
 */
export function renderContext(site: ISiteContext, path: string, file: string): IRenderContext {
  return {
    file,
    linkAt: site.linkAt,
    href: (target) => hrefOf(site, path, target),
    address: (href) => localHrefOf(site, path, file, href),
    locale: site.locale,
    untranslated: site.i18n.untranslated,
    sourceLocale: site.i18n.source,
    untranslatedNote: site.i18n.text('doc.untranslated'),
  };
}

/**
 * @summary Returns the translated doc comment of a symbol, or of one overload of it.
 * @description
 * An inherited comment uses the keys of the symbol it comes from, so one translation
 * serves every symbol that inherits it.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @param {number} [overload] The position of the overload, for the comment of one signature.
 * @returns {IDocComment | undefined} The comment, translated where the catalog has it.
 * @internal
 */
export function docOf(
  site: ISiteContext,
  symbol: IDocSymbol,
  overload?: number,
): IDocComment | undefined {
  const base = `sym:${symbol.inheritedFrom ?? symbol.id}`;
  if (overload === undefined) {
    return site.i18n.doc(symbol.doc, base);
  }
  return site.i18n.doc(symbol.signatures?.[overload]?.doc, `${base}(${overload})`);
}

/**
 * @summary Returns the relative URL of a target from a page.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {ILinkTarget} target The target.
 * @returns {string | undefined} The URL, or `undefined` when the target has no page.
 * @internal
 */
export function hrefOf(site: ISiteContext, path: string, target: ILinkTarget): string | undefined {
  if (target.url !== undefined) {
    return target.url;
  }
  const to = site.plan.pathOf(target);
  return to === undefined ? undefined : relativeUrl(path, to);
}

/**
 * @summary Returns the URL of a Markdown address: the page of a resource, of the examples or of a module, or the copy of an asset.
 * @description
 * The function serves resources, doc comments and examples, so a link works the same way in
 * each of them. An address on the web, and an anchor of the same page, stay as written. A
 * link to a whole-file translation goes to the page of its locale, and a link from a
 * translation to its own source goes to the source locale, so `[English](GUIDE.md)` works.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} from The file that has the link, relative to the workspace root.
 * @param {string} href The address as written.
 * @returns {string | null | undefined} The URL, `undefined` to keep the address, or `null` when the site does not have the target.
 * @internal
 */
export function localHrefOf(
  site: ISiteContext,
  path: string,
  from: string,
  href: string,
): string | null | undefined {
  const target = resolveLocalLink(from, href);
  if (target === undefined) {
    return undefined;
  }
  const { plan } = site;
  const url = (to: string): string => relativeUrl(path, to);
  const hash = href.includes('#') ? `#${href.slice(href.indexOf('#') + 1)}` : '';
  const translation = plan.translations.get(target);
  const resource = plan.resources.get(translation?.source ?? target);
  if (resource !== undefined) {
    const locale =
      translation?.locale ??
      (plan.translations.get(from)?.source === target ? site.i18n.source : site.locale);
    if (locale !== site.locale && site.locales.includes(locale)) {
      return `${url(localePath(site, resource.path, locale))}${hash}`;
    }
    if (resource.path === path) {
      return hash === '' ? url(path) : hash;
    }
    return `${url(resource.path)}${hash}`;
  }
  if (plan.landing.has(target)) {
    return `${url(plan.overview)}${hash}`;
  }
  const examples = plan.examplesPath(target);
  if (examples !== undefined) {
    return url(examples);
  }
  if (plan.assets.has(target)) {
    return url(plan.assetPath(target));
  }
  const module = plan.fileModule(target);
  const page = module === undefined ? undefined : plan.modules.get(module);
  // A missing file, a secret, a folder or a file with no page: the site does not have it.
  return page === undefined ? null : url(page.path);
}

/**
 * @summary Returns the file that the doc comment of a symbol comes from: the file of the source of an inherited comment.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The file, relative to the workspace root.
 * @internal
 */
export function docFileOf(site: ISiteContext, symbol: IDocSymbol): string {
  const source =
    symbol.inheritedFrom === undefined ? undefined : site.model.symbols[symbol.inheritedFrom];
  return (source ?? symbol).source.file;
}

/**
 * @summary Returns the path of the same page in another locale.
 * @description Every locale has the same pages under its own folder, `<version>/<locale>/`.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} locale The other locale.
 * @returns {string} The output path in the other locale.
 * @internal
 */
export function localePath(site: ISiteContext, path: string, locale: string): string {
  const prefix = `${site.plan.prefix}/`;
  return path.startsWith(prefix)
    ? `${site.plan.version}/${locale}/${path.slice(prefix.length)}`
    : path;
}

/**
 * @summary Returns the file name of the sidebar data of a project.
 * @param {IProjectModel} project The project.
 * @returns {string} The file name, for example `~40fx~2flib.js`.
 * @public
 */
export function navFileOf(project: IProjectModel): string {
  return `${[...project.info.name].map((char) => (/[A-Za-z0-9._-]/.test(char) ? char : `~${char.codePointAt(0)?.toString(16)}`)).join('')}.js`;
}

/**
 * @summary Writes one `extends` or `implements` entry: a link to its page, or its text.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IHeritageLink} link The entry.
 * @returns {string} The HTML.
 * @internal
 */
export function heritageLinkHtml(site: ISiteContext, path: string, link: IHeritageLink): string {
  const target = link.ref === undefined ? undefined : site.plan.pathOf({ ref: link.ref });
  const text = `<code>${escapeHtml(link.text)}</code>`;
  return target === undefined
    ? text
    : `<a href="${escapeUrl(relativeUrl(path, target))}">${text}</a>`;
}
