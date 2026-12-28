/**
 * @fileoverview
 * @summary The header of a page: the search, the versions, the languages and the appearance.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { ISocialLinks } from '../generate/generate.types.ts';
import { currentAttribute, escapeHtml, escapeUrl } from '../html/index.ts';
import { languageName } from '../languages/index.ts';
import type { IShell } from '../layout/layout.types.ts';
import { icon, localePath } from '../page-context/index.ts';
import type { IPageRegion } from '../page-writer/page-writer.types.ts';
import type { ISiteContext } from '../site.types.ts';
import { relativeUrl } from '../urls/index.ts';
import { versionsPath } from '../version-pages/index.ts';
import type { IChoiceExtras } from './header.types.ts';

/**
 * @summary Writes one group of choices of the Appearance panel, as radio buttons.
 * @description
 * The label shows a hint as its tooltip. The radio button has the same `title`, because a screen
 * reader takes the description of a control from the control, and not from its label.
 * @param {string} option The option name, for example `textStyle`.
 * @param {string} label The text of the group.
 * @param {string} groupIcon The icon name of the group.
 * @param {ReadonlyArray<readonly [value: string, text: string, extras?: IChoiceExtras]>} choices The values, their texts and what else they have.
 * @returns {string} The HTML.
 */
function choicesHtml(
  option: string,
  label: string,
  groupIcon: string,
  choices: ReadonlyArray<readonly [value: string, text: string, extras?: IChoiceExtras]>,
): string {
  const id = `tdc-option-${option}`;
  const items = choices
    .map(([value, text, { swatch, hint } = {}]) => {
      const tooltip = hint === undefined ? '' : ` title="${escapeHtml(hint)}"`;
      const input = `<input type="radio" name="${id}" value="${escapeHtml(value)}" data-option="${option}"${tooltip}>`;
      return swatch === undefined
        ? `<label${tooltip}>${input}${escapeHtml(text)}</label>`
        : `<label style="--tdc-swatch:${escapeHtml(swatch)}" title="${escapeHtml(text)}">${input}<span class="tdc-visually-hidden">${escapeHtml(text)}</span></label>`;
    })
    .join('');
  const kind = choices.some(([, , extras]) => extras?.swatch !== undefined) ? ' tdc-swatches' : '';
  return `<div class="tdc-option tdc-option-group" role="radiogroup" aria-labelledby="${id}"><span class="tdc-option-label" id="${id}">${icon(groupIcon)}${escapeHtml(label)}</span><div class="tdc-choices${kind}">${items}</div></div>`;
}

/**
 * @summary Writes one switch of the Appearance panel.
 * @param {string} option The option name, for example `glass`.
 * @param {string} label The text of the switch.
 * @param {string} switchIcon The icon name.
 * @returns {string} The HTML.
 */
function switchHtml(option: string, label: string, switchIcon: string): string {
  return `<label class="tdc-option"><span class="tdc-option-label">${icon(switchIcon)}${escapeHtml(label)}</span><input class="tdc-switch" type="checkbox" role="switch" data-option="${option}"></label>`;
}

/**
 * @summary Writes the Appearance panel of the deck (section 4 of `docs/DESIGN.md`).
 *
 * @description
 * The panel has the text size, the text style, the accent of the runtime set, the
 * surfaces, the color scheme (light, dark or system), liquid glass, high contrast and the
 * layout width. It is hidden in the HTML, because its controls need the base script, which
 * shows it.
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML.
 */
export function appearanceHtml(site: ISiteContext): string {
  const text = site.i18n.text;
  // A built-in accent has a message; an accent of the project keeps its own label.
  const accents = Object.entries(site.accents).map(([name, accent]) => {
    const key = `accent.${name}`;
    const label = text(key);
    return [name, label === key ? accent.label : label, { swatch: accent.light }] as const;
  });
  return `<section class="tdc-appearance" aria-labelledby="tdc-appearance-title" hidden>
<h2 class="tdc-panel-title" id="tdc-appearance-title">${icon('appearance')}${site.i18n.t('appearance.title')}</h2>
<div class="tdc-option tdc-option-group"><label class="tdc-option-label" for="tdc-font-scale">${icon('text-size')}${site.i18n.t('appearance.textSize')}</label><input id="tdc-font-scale" type="range" min="0.875" max="1.5" step="0.125" value="1" data-option="fontScale"></div>
${choicesHtml('textStyle', text('appearance.textStyle'), 'keyword', [
  ['regular', text('appearance.regular')],
  ['italic', text('appearance.italic')],
  ['bold', text('appearance.bold')],
])}
${choicesHtml('accent', text('appearance.accent'), 'accent', accents)}
${choicesHtml('surfaces', text('appearance.surfaces'), 'surfaces', [
  ['flat', text('appearance.flat')],
  ['outlined', text('appearance.outlined')],
  ['raised', text('appearance.raised'), { hint: text('appearance.raisedHint') }],
])}
${choicesHtml('colorScheme', text('appearance.colorScheme'), 'dark-mode', [
  ['light', text('appearance.light')],
  ['dark', text('appearance.dark')],
  ['system', text('appearance.system'), { hint: text('appearance.systemHint') }],
])}
${switchHtml('glass', text('appearance.liquidGlass'), 'liquid-glass')}
${switchHtml('contrast', text('appearance.highContrast'), 'high-contrast')}
${choicesHtml('width', text('appearance.layoutWidth'), 'layout-width', [
  ['compact', text('appearance.compact')],
  ['comfort', text('appearance.comfort')],
  ['wide', text('appearance.wide')],
])}
<button type="button" data-option-reset>${site.i18n.t('appearance.reset')}</button>
</section>`;
}

/**
 * @summary Writes the news section: the newest entries that the build loaded.
 * @description The enhanced layer loads the feed again over HTTP and replaces the entries.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML, or `''` when the site has no news.
 */
export function newsHtml(site: ISiteContext): string {
  const news = site.news;
  if (news === undefined) {
    return '';
  }
  const count = news.count ?? 3;
  const items = news.items.slice(0, count).map((item) => {
    const date = new Date(`${item.date}T00:00:00Z`).toLocaleDateString(site.locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const meta =
      item.label === undefined ? date : site.i18n.text('news.meta', { label: item.label, date });
    const title =
      item.url === undefined
        ? escapeHtml(item.title)
        : `<a href="${escapeUrl(item.url)}">${escapeHtml(item.title)}</a>`;
    return `<li><p class="tdc-news-meta">${escapeHtml(meta)}</p><h3 class="tdc-news-title">${title}</h3></li>`;
  });
  const live =
    news.url !== undefined && /^https?:/i.test(news.url)
      ? ` data-news-url="${escapeUrl(news.url)}" data-news-count="${count}"`
      : '';
  return `<section class="tdc-news" id="news"${live}><h2 class="tdc-section-title">${icon('news')}${site.i18n.t('section.news')}</h2><ul class="tdc-news-list">${items.join('')}</ul></section>`;
}

/**
 * @summary Writes the header links of the config, before the links to the site pages.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML.
 */
export function headerLinksHtml(site: ISiteContext): string {
  return site.headerLinks
    .map((link) => {
      const external = /^[a-z][a-z0-9+.-]*:/i.test(link.href);
      const linkIcon = link.icon ?? (external ? 'external-link' : undefined);
      const description =
        link.description === undefined ? '' : ` title="${escapeHtml(link.description)}"`;
      return `<a href="${escapeUrl(link.href)}"${description}${external ? ' rel="noopener"' : ''}>${linkIcon === undefined ? '' : icon(linkIcon)}<span>${escapeHtml(link.label)}</span></a>`;
    })
    .join('\n');
}

/**
 * @summary Writes the floating pill of social links, when the config has any.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML, or `''`.
 */
export function socialRegion(site: ISiteContext): IPageRegion | undefined {
  const kinds: ReadonlyArray<keyof ISocialLinks> = ['repository', 'chat', 'video', 'feed'];
  const links = kinds.flatMap((key) => {
    const href = site.social[key];
    const label = site.i18n.t(`social.${key}`);
    return href === undefined
      ? []
      : [
          `<a href="${escapeUrl(href)}" aria-label="${label}" title="${label}" rel="noopener">${icon(key)}</a>`,
        ];
  });
  return links.length === 0
    ? undefined
    : { label: site.i18n.text('nav.community'), html: links.join('') };
}

/**
 * @summary Writes the symbol search of the header (M6), and the search button of small screens.
 *
 * @description
 * The form is a search landmark with a labelled search field, a status line that screen
 * readers announce, and a panel of result links. The base script loads the index on first
 * use and fills the panel. With no script, the form opens the A–Z index, where the browser
 * can find a name. On tablets and phones, the search button opens the form.
 *
 * @param {ISiteContext} site The site.
 * @param {(to: string) => string} url Makes the relative URL of a site path from the page.
 * @returns {string} The HTML.
 */
export function searchHtml(site: ISiteContext, url: (to: string) => string): string {
  const prompt = site.i18n.t('search.prompt');
  return `<form class="tdc-search" role="search" action="${url(site.plan.index)}" method="get" data-search-index="${url(`${site.plan.version}/data/search/${site.locale}.js`)}?v=${site.build}"${site.searchWorker === true ? ' data-search-worker' : ''}>
<label class="tdc-visually-hidden" for="tdc-search-input">${prompt}</label>
${icon('search')}
<input class="tdc-search-input" id="tdc-search-input" type="search" name="q" placeholder="${prompt}" autocomplete="off" spellcheck="false" aria-controls="tdc-search-results" aria-describedby="tdc-search-status">
<kbd class="tdc-search-key" aria-hidden="true">/</kbd>
<p class="tdc-visually-hidden" id="tdc-search-status" role="status"></p>
<div class="tdc-search-panel" id="tdc-search-results" hidden><ul class="tdc-search-list"></ul></div>
</form>
<a class="tdc-search-open" href="${url(site.plan.index)}" aria-label="${site.i18n.t('search.open')}">${icon('search')}</a>`;
}

/**
 * @summary Writes the language picker of the header: the language of the page, and links to the same page in the other languages.
 * @description A site with one locale has no picker. The links work with no script.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML, or `''`.
 */
export function languageHtml(site: ISiteContext, shell: IShell): string {
  if (site.locales.length < 2) {
    return '';
  }
  const items = site.locales
    .map((locale) => {
      const current = currentAttribute(locale === site.locale, 'true');
      return `<li><a href="${escapeUrl(relativeUrl(shell.path, localePath(site, shell.path, locale)))}" hreflang="${escapeHtml(locale)}" lang="${escapeHtml(locale)}"${current}>${escapeHtml(languageName(locale))}</a></li>`;
    })
    .join('');
  return `<details class="tdc-more tdc-language"><summary>${icon('language')}<span class="tdc-language-name">${escapeHtml(languageName(site.locale))}</span><span class="tdc-visually-hidden">${site.i18n.t('nav.language')}</span></summary>
<div class="tdc-more-menu"><ul class="tdc-more-list">${items}</ul></div>
</details>`;
}

/**
 * @summary Writes the version of the page in the header: a link to the list of every version.
 * @description
 * `versions.js` puts a menu in its place. The link works with no script, in a browser with no
 * popover, and when the list cannot load.
 * @param {ISiteContext} site The site.
 * @param {(to: string) => string} url Makes the relative URL of a site path from the page.
 * @returns {string} The HTML.
 */
export function versionHtml(site: ISiteContext, url: (to: string) => string): string {
  return `<a class="tdc-version" href="${url(versionsPath(site.locale))}">${icon('since', true)}<span class="tdc-visually-hidden">${site.i18n.t('version.label')}</span> <bdi>${escapeHtml(site.plan.version)}</bdi></a>`;
}

/**
 * @summary Writes the account part of the header: the sign-in button, and the menu of a signed-in reader.
 * @description Both are hidden until `assets/js/sign-in.js` knows if the reader has a session.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML, or `''` for a site with no sign-in.
 */
export function accountHtml(site: ISiteContext): string {
  const t = site.i18n.t;
  return site.signIn === undefined
    ? ''
    : `<button type="button" class="tdc-sign-in" hidden>${icon('user')}<span>${t('signIn.open')}</span></button>
<details class="tdc-more tdc-account" hidden><summary>${icon('user')}<span class="tdc-account-name" aria-hidden="true"></span><span class="tdc-visually-hidden tdc-account-label"></span></summary>
<div class="tdc-more-menu"><ul class="tdc-more-list"><li><button type="button" class="tdc-log-out">${t('signIn.logOut')}</button></li></ul></div>
</details>
`;
}
