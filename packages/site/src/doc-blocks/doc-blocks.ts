/**
 * @fileoverview
 * @summary Writes the badges of a symbol or a module, and the tags after the description of a comment.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { TAG, type IBlockTagNode, type IDocComment } from '@tsdocurator/core/doctree';
import type { ILinkTarget } from '@tsdocurator/core/model';

import { escapeHtml, escapeUrl } from '../html/index.ts';
import { hrefOf, icon } from '../page-context/index.ts';
import { blocksOf, inlineHtml, otherBlocks } from '../render-doc/index.ts';
import type { IRenderContext } from '../render-doc/render-doc.types.ts';
import type { ISiteContext } from '../site.types.ts';
import { BADGE_ICONS, BADGE_TAGS, FACT_TAGS } from './doc-blocks.const.ts';
import type { IBadgeSource } from './doc-blocks.types.ts';
import { bracedText, tagTitle } from './doc-blocks.utils.ts';

/**
 * @summary Writes the badges of a symbol or a module: modifiers, release tags, deprecation and version, each with its icon.
 * @param {ISiteContext} site The site, for the names of the badges.
 * @param {IBadgeSource} source The symbol, or the comment of the module.
 * @returns {string} The HTML of the badge list, or `''`.
 */
export function badgesHtml(site: ISiteContext, source: IBadgeSource): string {
  const text = site.i18n.text;
  const badges: Array<readonly [name: string, label: string]> = source.modifiers.map(
    (modifier) => [modifier, text(`modifier.${modifier}`)] as const,
  );
  for (const tag of BADGE_TAGS) {
    if (blocksOf(source.doc, tag).length > 0) {
      badges.push([tag, text(`modifier.${tag}`)]);
    }
  }
  if (source.since !== undefined) {
    badges.push(['since', text('doc.since', { version: source.since })]);
  }
  if (badges.length === 0) {
    return '';
  }
  // Each badge is an icon. The icons overlap like an avatar group, and a badge widens to
  // show its text on hover or keyboard focus. The text stays in the page for screen readers.
  const items = badges.map(([name, label]) => {
    const badgeIcon = Object.hasOwn(BADGE_ICONS, name) ? (BADGE_ICONS[name] as string) : name;
    return `<li class="tdc-badge" data-badge="${escapeHtml(name)}" tabindex="0" title="${escapeHtml(label)}">${icon(badgeIcon, true)}<span class="tdc-badge-text">${escapeHtml(label)}</span></li>`;
  });
  return `<ul class="tdc-badges" aria-label="${site.i18n.t('doc.badges')}">${items.join('')}</ul>`;
}

/**
 * @summary Writes a list of block tags with a title, such as the `@throws` or `@see` of a symbol.
 * @param {string} title The HTML of the title of the list.
 * @param {readonly IBlockTagNode[]} blocks The blocks. A block with no text is not in the list.
 * @param {IRenderContext} context The link context.
 * @param {(block: IBlockTagNode) => string} [prefix] Writes the part before the content of a block.
 * @returns {string} The HTML, or `''` when no block has a text.
 */
function blockList(
  title: string,
  blocks: readonly IBlockTagNode[],
  context: IRenderContext,
  prefix: (block: IBlockTagNode) => string = () => '',
): string {
  const items = blocks
    .map((block) => `${prefix(block)}${inlineHtml(block.content, context)}`)
    .filter((item) => item !== '')
    .map((item) => `<li>${item}</li>`)
    .join('');
  return items === ''
    ? ''
    : `<h4 class="tdc-block-title">${title}</h4><ul class="tdc-block-list">${items}</ul>`;
}

/**
 * @summary Writes the notes of a comment that say why a symbol is deprecated.
 * @param {ISiteContext} site The site.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, or `''`.
 */
export function deprecatedHtml(
  site: ISiteContext,
  doc: IDocComment | undefined,
  context: IRenderContext,
): string {
  return blocksOf(doc, TAG.DEPRECATED)
    .map(
      (block) =>
        `<div class="tdc-callout" data-callout="deprecated"><p><strong>${site.i18n.t('doc.deprecated')}</strong></p>${inlineHtml(block.content, context)}</div>`,
    )
    .join('');
}

/**
 * @summary Writes the tags of a comment after its parameters: type parameters, returns, throws, examples, notes, see-also and facts such as the version.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocComment | undefined} doc The comment of a symbol, of one overload, or of a module.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML.
 */
export function blocksHtml(
  site: ISiteContext,
  path: string,
  doc: IDocComment | undefined,
  context: IRenderContext,
): string {
  const t = site.i18n.t;
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const braces = (block: IBlockTagNode): string => {
    const text = bracedText(block);
    return text === '' ? '' : `<code>${escapeHtml(text)}</code> `;
  };
  const parts: string[] = [];
  parts.push(
    blockList(
      t('doc.typeParameters'),
      blocksOf(doc, TAG.TEMPLATE),
      context,
      (block) => `<code>${escapeHtml(block.parameter?.name ?? '')}</code> `,
    ),
  );
  parts.push(blockList(t('doc.returns'), blocksOf(doc, TAG.RETURNS), context));
  parts.push(blockList(t('doc.throws'), blocksOf(doc, TAG.THROWS), context, braces));
  parts.push(blockList(t('doc.default'), blocksOf(doc, TAG.DEFAULT_VALUE), context, braces));
  for (const example of blocksOf(doc, TAG.EXAMPLE)) {
    parts.push(
      `<div class="tdc-example">${example.title === undefined ? '' : `<p class="tdc-example-title">${escapeHtml(example.title)}</p>`}${inlineHtml(example.content, context)}</div>`,
    );
  }
  parts.push(blockList(t('doc.notes'), blocksOf(doc, TAG.NOTE), context));
  for (const [name, blocks] of otherBlocks(doc)) {
    parts.push(blockList(escapeHtml(tagTitle(name)), blocks, context, braces));
  }
  parts.push(
    blockList(t('doc.seeAlso'), blocksOf(doc, TAG.SEE), context, (block) => {
      if (block.reference === undefined) {
        return '';
      }
      const target = site.linkAt(context.file, block.range.start);
      const url = target === undefined ? undefined : href(target);
      const label = `<code>${escapeHtml(block.reference.text)}</code>`;
      return url === undefined ? `${label} ` : `<a href="${escapeUrl(url)}">${label}</a> `;
    }),
  );
  for (const tag of FACT_TAGS) {
    parts.push(blockList(t(`doc.${tag}`), blocksOf(doc, tag), context));
  }
  return parts.join('');
}
