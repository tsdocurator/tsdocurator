/**
 * @fileoverview
 * @summary The page of the releases: each past release with its date, its state on npm, and its notes.
 * @description
 * ```text
 *   releases.html             in the source language of the newest version
 *   releases.<locale>.html    the same page in each language of the site
 * ```
 *
 * The notes and the messages come from GitHub and npm, not from the repository. So their HTML
 * is text (R-21), and only web addresses stay links. An image is its alternative text, so a
 * page of the docs sends no request to an address that a release note names.
 *
 * @example
 * The notes of a release, under a heading of level 2
 * ```ts
 * notesHtml('## Fixes\n\n- The queue ends.', {}); // '<h3 class="tdc-md">Fixes</h3><ul ...'
 * ```
 * @author MathAid
 */

import { renderCommentMarkdown } from '@tsdocurator/resources';

import { escapeHtml, escapeUrl } from './html.ts';
import type { ITranslator } from './i18n.ts';
import type { IRelease } from './releases.ts';

/**
 * @summary The HTML that GitHub adds to notes: the comment of generated notes, and the images of its editor.
 * @type {RegExp}
 */
const GITHUB_HTML = /<!--[\s\S]*?-->|<img\b[^>]*>/gi;

/**
 * @summary A heading tag of the rendered notes, with its slash and its level.
 * @type {RegExp}
 */
const HEADING = /<(\/?)h([4-6])(?=[ >])/g;

/**
 * @summary Renders the notes of a release.
 *
 * @description
 * The highest heading of the notes becomes `<h3>`, because the release is the `<h2>` above it.
 * An address with no scheme leads to GitHub and not to a page of the site, so it is text.
 *
 * @example
 * Example 1: HTML is text
 * ```ts
 * notesHtml('<script>run()</script>', {}); // '<p>&lt;script&gt;run()&lt;/script&gt;</p>'
 * ```
 *
 * @example
 * Example 2: The notes are in the language of the project
 * ```ts
 * notesHtml('New docs.', { lang: 'en', dir: 'ltr' }); // '<p lang="en" dir="ltr">New docs.</p>'
 * ```
 *
 * @param {string} notes The notes, in Markdown.
 * @param {Readonly<Record<string, string>>} attributes The attributes of each block, such as the language.
 * @returns {string} The HTML.
 *
 * @internal
 */
export function notesHtml(notes: string, attributes: Readonly<Record<string, string>>): string {
  const html = renderCommentMarkdown(notes.replace(/\r\n?/g, '\n').replace(GITHUB_HTML, ''), {
    parts: [],
    html: false,
    href: (href, kind) => (kind === 'link' && /^https?:/i.test(href) ? undefined : null),
    attributes,
  });
  const levels = [...html.matchAll(HEADING)].map((match) => Number(match[2]));
  const up = levels.length === 0 ? 0 : Math.min(...levels) - 3;
  return html.replace(
    HEADING,
    (_, slash: string, level: string) => `<${slash}h${Number(level) - up}`,
  );
}

/**
 * @summary What the page needs from the site.
 * @internal
 */
export interface IReleasesContext {
  /** The translations of the page. */
  readonly i18n: ITranslator;
  /** The language of the notes: the source language of the site. */
  readonly source: string;
  /** Returns the address of the docs of a version, or `undefined` when the site does not have them. */
  readonly docsOf: (version: string) => string | undefined;
  /** Writes a date in the language of the page. */
  readonly dateHtml: (date: string | undefined) => string;
}

/**
 * @summary Makes the sections of the page, one for each release.
 * @param {readonly IRelease[]} releases The releases, the newest first.
 * @param {IReleasesContext} context The translations and the versions of the site.
 * @returns {string} The HTML.
 * @internal
 */
export function releaseSections(releases: readonly IRelease[], context: IReleasesContext): string {
  const { i18n, source, docsOf, dateHtml } = context;
  const { t } = i18n;
  const language = { lang: source, dir: 'auto' };
  return releases
    .map((release) => {
      const { version, kind, date, npm, github } = release;
      const docs = docsOf(version);
      const name = `<bdi>${escapeHtml(version)}</bdi>`;
      const tags = (npm?.tags ?? [])
        .map((tag) => ` <span class="tdc-version-tag">${escapeHtml(tag)}</span>`)
        .join('');
      const facts = [
        t(`version.kind.${kind}`),
        dateHtml(date),
        docs === undefined ? t('release.noDocs') : '',
        npm?.url === undefined ? '' : `<a href="${escapeUrl(npm.url)}">${t('release.npm')}</a>`,
        github === undefined ? '' : `<a href="${escapeUrl(github.url)}">${t('release.github')}</a>`,
      ].filter((fact) => fact !== '');
      const deprecated =
        npm?.deprecated === undefined
          ? ''
          : `<div class="tdc-callout" data-callout="deprecated"><p><strong>${t('release.deprecated')}</strong></p><p lang="${escapeHtml(source)}" dir="auto">${escapeHtml(npm.deprecated)}</p></div>\n`;
      return `<section class="tdc-release" id="${escapeHtml(version)}">
<h2 class="tdc-section-title">${docs === undefined ? name : `<a href="${docs}">${name}</a>`}${tags}</h2>
<ul class="tdc-release-facts">${facts.map((fact) => `<li>${fact}</li>`).join('')}</ul>
${deprecated}${github?.notes === undefined ? '' : `<div class="tdc-release-notes">${notesHtml(github.notes, language)}</div>\n`}</section>`;
    })
    .join('\n');
}
