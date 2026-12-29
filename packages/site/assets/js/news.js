// @ts-self-types="./news.d.ts"

/**
 * @fileoverview
 * @summary Reads a news feed in one of three formats: JSON, Markdown with front matter, or an HTML fragment.
 * @description
 * The build reads the feed one time, and the enhanced layer of the site reads it again at run time.
 * So this ES module works in Node.js and in the browser. It has no imports.
 *
 * | Format   | Shape                                                                                  |
 * | -------- | -------------------------------------------------------------------------------------- |
 * | JSON     | `{ "items": [{ "title", "date", "label"?, "url"?, "summary"? }] }`, or the array alone |
 * | Markdown | entries of front matter (`title:`, `date:`, `label:`, `url:`) between `---` lines, each followed by its summary |
 * | HTML     | `<article data-date data-label><h3><a href>title</a></h3><p>summary</p></article>` elements |
 *
 * The reader keeps only text: it removes tags and decodes the common entities, so a feed
 * cannot add markup to a page. A URL must be `http:`, `https:` or relative, or the entry has
 * no link. Entries with no title or no valid date are left out. The result is newest first.
 * @author MathAid
 */

/**
 * @summary The entities that the reader decodes in HTML text.
 * @type {Readonly<Record<string, string>>}
 */
const ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * @summary Turns HTML into plain text: removes the tags, decodes the entities and joins the spaces.
 * @param {string} html The HTML.
 * @returns {string} The text.
 */
function textOf(html) {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @summary Returns a URL when it is safe for a link: `http:`, `https:`, or relative with no scheme.
 * @param {unknown} url The URL.
 * @returns {string | undefined} The URL, or `undefined`.
 */
function safeUrl(url) {
  if (typeof url !== 'string' || url.trim() === '') {
    return undefined;
  }
  const value = url.trim();
  // Browsers ignore control characters and spaces in a scheme, so remove them before the check.
  // eslint-disable-next-line no-control-regex
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value.replace(/[\u0000- ]/g, ''));
  return scheme === null || /^https?$/i.test(scheme[1]) ? value : undefined;
}

/**
 * @summary Makes one news entry from raw fields, or returns `undefined` when the title or the date is missing.
 * @param {Record<string, unknown>} fields The raw fields.
 * @returns {{ title: string, date: string, label?: string, url?: string, summary?: string } | undefined} The entry.
 */
function entryOf(fields) {
  const title = typeof fields.title === 'string' ? textOf(fields.title) : '';
  const date = typeof fields.date === 'string' ? fields.date.trim() : '';
  if (title === '' || !/^\d{4}-\d{2}-\d{2}/.test(date) || Number.isNaN(Date.parse(date))) {
    return undefined;
  }
  const entry = { title, date: date.slice(0, 10) };
  if (typeof fields.label === 'string' && textOf(fields.label) !== '') {
    entry.label = textOf(fields.label);
  }
  const url = safeUrl(fields.url);
  if (url !== undefined) {
    entry.url = url;
  }
  if (typeof fields.summary === 'string' && textOf(fields.summary) !== '') {
    entry.summary = textOf(fields.summary);
  }
  return entry;
}

/**
 * @summary Reads the entries of a Markdown feed: front matter between `---` lines, then the summary.
 * @param {string} text The feed.
 * @returns {Array<Record<string, unknown>>} The raw entries.
 */
function markdownEntries(text) {
  const parts = text.replace(/\r\n?/g, '\n').split(/^---[ \t]*$/m);
  const entries = [];
  // parts: [before, front 1, body 1, front 2, body 2, ...]
  for (let index = 1; index < parts.length; index += 2) {
    const fields = {};
    for (const line of parts[index].split('\n')) {
      const match = /^([A-Za-z]+):\s*(.*)$/.exec(line.trim());
      if (match !== null) {
        fields[match[1].toLowerCase()] = match[2].replace(/^(["'])(.*)\1$/, '$2');
      }
    }
    const body = (parts[index + 1] ?? '').trim();
    if (body !== '' && fields.summary === undefined) {
      // The first paragraph is the summary. Markdown marks are removed, so it is plain text.
      fields.summary = body
        .split(/\n\s*\n/)[0]
        .replace(/[*_`#>]/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    }
    entries.push(fields);
  }
  return entries;
}

/**
 * @summary Reads the entries of an HTML feed: `<article>` elements with `data-date` and `data-label`.
 * @param {string} html The feed.
 * @returns {Array<Record<string, unknown>>} The raw entries.
 */
function htmlEntries(html) {
  const entries = [];
  for (const match of html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/gi)) {
    const attributes = match[1];
    const body = match[2];
    const attribute = (name) => new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i').exec(attributes)?.[1];
    const heading = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(body)?.[1] ?? '';
    const href = /<a\b[^>]*href\s*=\s*"([^"]*)"/i.exec(heading)?.[1];
    const paragraph = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(body)?.[1];
    entries.push({
      title: heading,
      date: attribute('data-date'),
      label: attribute('data-label'),
      url: href === undefined ? undefined : textOf(href),
      summary: paragraph,
    });
  }
  return entries;
}

/**
 * @summary Reads a news feed and returns its entries, newest first.
 *
 * @description
 * The function picks the format from the content type, then from the start of the text. `{` or `[`
 * is JSON, `<` is HTML, and all other text is Markdown. A feed that cannot be read gives no
 * entries.
 *
 * @example
 * Example 1: A JSON feed
 * ```js
 * parseNews('{"items":[{"title":"Core 4.2","date":"2026-09-28","label":"Release"}]}');
 * ```
 *
 * @example
 * Example 2: A Markdown feed
 * ```js
 * parseNews('---\ntitle: Core 4.2\ndate: 2026-09-28\n---\nA ring buffer.', 'text/markdown');
 * ```
 *
 * @param {string} text The feed.
 * @param {string} [contentType] The content type of the response, when there is one.
 * @returns {Array<{ title: string, date: string, label?: string, url?: string, summary?: string }>} The entries.
 */
export function parseNews(text, contentType = '') {
  const start = text.trimStart()[0];
  let raw;
  try {
    if (/json/i.test(contentType) || start === '{' || start === '[') {
      const data = JSON.parse(text);
      raw = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
    } else if (/html/i.test(contentType) || start === '<') {
      raw = htmlEntries(text);
    } else {
      raw = markdownEntries(text);
    }
  } catch {
    return [];
  }
  return raw
    .filter((fields) => fields !== null && typeof fields === 'object')
    .map(entryOf)
    .filter((entry) => entry !== undefined)
    .sort((a, b) => b.date.localeCompare(a.date));
}
