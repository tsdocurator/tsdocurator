/**
 * @fileoverview
 * @summary The enhanced layer of the site: WebKrnl's design system and settings, the live news feed, and the start of the playground.
 * @description
 * The base script loads this ES module only over HTTP, with an import map that points the
 * `@webkrnl/*` names at `assets/js/vendor/webkrnl/`.
 * When the module fails, the base layer keeps working, because every option already works
 * there.
 *
 * ```text
 *   Kernel
 *   +-- security/consent        required by Settings
 *   +-- state/settings          appearance.* (WebKrnl) and tsdocurator.* (this layer), seeded from storage
 *   +-- branding/design-system  writes the theme attributes through an adapter root
 *
 *   window.__TDC__.appearance.set(changes)  <-- the Appearance panel of the base script
 * ```
 *
 * WebKrnl puts its features in groups, and a feature finds another one by its full id, such
 * as `state/settings`. The ready-made groups (`createState`) load every feature of the group.
 * This layer makes the same groups with `defineGroup` and one member each, so the page loads
 * about a third of the code.
 *
 * The adapter root lets the Design System set only the theme attributes and the font sizes. The
 * style sheet already has every mode. The tsdocurator options (accent, glass) are style rules, and
 * inline values hide them.
 *
 * Settings has no store of its own here, so the saved choices become the defaults of the
 * settings. Nothing is lost on start, and the first paint stays right.
 * @author MathAid
 */

import { Kernel, defineGroup } from '@webkrnl/core';
import { createConsent } from '@webkrnl/security/consent';
import { createSettings } from '@webkrnl/state/settings';
import { APPEARANCE_SETTINGS, createDesignSystem } from '@webkrnl/branding/design-system';

import { parseNews } from './news.js';

/** The root element of the page. A sign-in puts another document in the place of this one. */
let root = document.documentElement;

/** The shared data of the base layer. */
const shared = (window.__TDC__ = window.__TDC__ || {});

/** Stops the parts that belong to the document: the kernel. */
let stops = [];

/** Stops the search worker. A sign-in in an app starts it again, with the complete index. */
let stopSearch = () => {};

/** The module of the sign-in, on a site that has one. */
let signIn = null;

/** Stops the parts that belong to the page: the playground. An app shows many pages in one document. */
let stopPage = () => {};

/** The document that the kernel and the worker run for, or `null` before the start. */
let started = null;

/** The WebKrnl appearance keys, by the short names of the panel. */
const WEBKRNL_KEYS = {
  colorScheme: 'appearance.colorScheme',
  contrast: 'appearance.contrast',
  fontScale: 'appearance.fontScale',
};

/**
 * The tsdocurator options: the setting key, the pattern of a value and the default. The accent has no
 * default, because each project has its own list. An empty accent is one that the reader did not choose.
 */
const TDC_OPTIONS = {
  glass: ['tsdocurator.glass', /^(auto|on|off)$/, 'auto'],
  textStyle: ['tsdocurator.textStyle', /^(regular|italic|bold)$/, 'regular'],
  accent: ['tsdocurator.accent', /^(?:[a-z][a-z0-9-]*)?$/, ''],
  surfaces: ['tsdocurator.surfaces', /^(flat|outlined|raised)$/, 'outlined'],
  width: ['tsdocurator.width', /^(compact|comfort|wide)$/, 'wide'],
};

/**
 * @summary Reads a saved JSON object, or returns an empty object.
 * @param {string} key The storage key.
 * @returns {Record<string, unknown>} The object.
 */
function stored(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    return value !== null && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/**
 * @summary Makes the setting definitions: WebKrnl's appearance settings and the tsdocurator options, with the saved values as defaults.
 * @returns {Record<string, object>} The definitions, by setting key.
 */
function definitions() {
  const theme = stored('platform:theme');
  const options = stored('tdc:appearance');
  const out = {};
  for (const [key, definition] of Object.entries(APPEARANCE_SETTINGS)) {
    const short = key.slice('appearance.'.length);
    const saved = theme[short];
    out[key] = definition.validate(saved) ? { ...definition, default: saved } : definition;
  }
  for (const [short, [key, pattern, fallback]] of Object.entries(TDC_OPTIONS)) {
    const saved = options[short];
    out[key] = {
      default: typeof saved === 'string' && pattern.test(saved) ? saved : fallback,
      validate: (value) => typeof value === 'string' && pattern.test(value),
      kind: 'device',
    };
  }
  return out;
}

/**
 * The adapter root of the Design System: the theme attributes and the font sizes reach the
 * page. Other tokens, `lang` and `dir` stay with the style sheet and the generator.
 */
const themeRoot = {
  style: {
    setProperty(name, value) {
      if (name === 'color-scheme' || name.startsWith('--ds-font-size-')) {
        root.style.setProperty(name, value);
      }
    },
  },
  setAttribute(name, value) {
    if (name !== 'lang' && name !== 'dir') {
      root.setAttribute(name, value);
    }
  },
  removeAttribute(name) {
    if (name !== 'lang' && name !== 'dir') {
      root.removeAttribute(name);
    }
  },
};

/**
 * @summary Starts the kernel, and gives the Appearance panel a way to save through WebKrnl.
 * @returns {Promise<void>}
 */
async function startAppearance() {
  const fontTokens = shared.fontTokens || {};
  const kernel = new Kernel([
    defineGroup({ id: 'security', members: [createConsent()] }),
    defineGroup({ id: 'state', members: [createSettings({ definitions: definitions() })] }),
    defineGroup({
      id: 'branding',
      members: [createDesignSystem({ tokens: { base: fontTokens }, root: themeRoot })],
    }),
  ]);
  stops.push(() => void kernel.stop());
  await kernel.start();
  const settings = kernel.unit('state/settings').control;
  const designSystem = kernel.unit('branding/design-system').control;
  if (!settings || !designSystem) {
    return;
  }
  // The tsdocurator options are not in WebKrnl's store, so this layer saves them. An option with no
  // choice stays out, so the page keeps the colors of the project.
  settings.views.values.subscribe(() => {
    const values = settings.views.values.getSnapshot();
    const out = {};
    for (const [short, [key]] of Object.entries(TDC_OPTIONS)) {
      if (values[key] !== '') {
        out[short] = values[key];
      }
    }
    try {
      localStorage.setItem('tdc:appearance', JSON.stringify(out));
    } catch {
      // Storage is blocked. The choices last until the page closes.
    }
  });
  shared.appearance = {
    /**
     * @summary Saves changes of the Appearance panel through WebKrnl.
     * @param {Record<string, unknown>} changes The changes, by the short names of the panel.
     * @returns {Promise<void>}
     */
    async set(changes) {
      const webkrnl = {};
      const ours = {};
      for (const [short, value] of Object.entries(changes)) {
        if (short in WEBKRNL_KEYS) {
          webkrnl[short] = value;
        } else if (short in TDC_OPTIONS) {
          ours[TDC_OPTIONS[short][0]] = value;
        }
      }
      if (Object.keys(webkrnl).length > 0) {
        await designSystem.commands.setAppearance(webkrnl);
      }
      if (Object.keys(ours).length > 0) {
        await settings.commands.update(ours);
      }
    },
  };
  root.setAttribute('data-enhanced', '');
  window.addEventListener('pagehide', () => void kernel.stop(), { once: true });
}

/**
 * @summary Writes the news entries into a news list, newest first, with no HTML from the feed.
 * @param {HTMLElement} list The list element.
 * @param {Array<{ title: string, date: string, label?: string, url?: string }>} items The entries.
 * @param {number} count The number of entries to show.
 * @returns {void}
 */
function showNews(list, items, count) {
  list.textContent = '';
  for (const item of items.slice(0, count)) {
    const entry = document.createElement('li');
    const meta = document.createElement('p');
    meta.className = 'tdc-news-meta';
    const date = new Date(`${item.date}T00:00:00Z`).toLocaleDateString(root.lang || undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    meta.textContent = item.label ? `${item.label} · ${date}` : date;
    const title = document.createElement('h3');
    title.className = 'tdc-news-title';
    if (item.url) {
      const link = document.createElement('a');
      link.href = item.url;
      link.textContent = item.title;
      title.appendChild(link);
    } else {
      title.textContent = item.title;
    }
    entry.appendChild(meta);
    entry.appendChild(title);
    list.appendChild(entry);
  }
}

/**
 * @summary Loads the news feed again, and replaces the copy of the build when it works.
 * @returns {Promise<void>}
 */
async function refreshNews() {
  const section = document.querySelector('.tdc-news[data-news-url]');
  const list = section && section.querySelector('.tdc-news-list');
  if (!section || !list) {
    return;
  }
  try {
    const response = await fetch(section.getAttribute('data-news-url'), { cache: 'no-cache' });
    if (!response.ok) {
      return;
    }
    const items = parseNews(await response.text(), response.headers.get('content-type') || '');
    if (items.length > 0) {
      showNews(list, items, Number(section.getAttribute('data-news-count')) || 3);
    }
  } catch {
    // The copy of the build stays.
  }
}

/**
 * @summary Runs the symbol search in a worker, so a large index never blocks typing.
 * @description
 * The build marks the search form with `data-search-worker` only for a large index (over 1 MB). For
 * a small index, the messages cost more than the query. The worker loads the same engine and index
 * as the page. The base script asks `window.__TDC__.searchProvider` first. When the worker fails,
 * it removes the provider and searches on the page.
 * @returns {Promise<void>}
 */
async function startSearchWorker() {
  stopSearch();
  const form = document.querySelector('.tdc-search');
  // Only a large index uses the worker: for a small one, the messages cost more than the query.
  if (!form || !form.hasAttribute('data-search-worker') || typeof Worker !== 'function') {
    return;
  }
  // The hash of the build is in the address of this module, and the same one is good for the others.
  const { search } = new URL(import.meta.url);
  const worker = new Worker(new URL(`search-worker.js${search}`, import.meta.url));
  let isStopped = false;
  stopSearch = () => {
    isStopped = true;
    worker.terminate();
    delete shared.searchProvider;
  };
  const pending = new Map();
  let next = 0;
  worker.onmessage = (event) => {
    const done = pending.get(event.data.id);
    pending.delete(event.data.id);
    done?.resolve(event.data.results);
  };
  worker.onerror = () => {
    // The page searches by itself from now on.
    delete shared.searchProvider;
    for (const done of pending.values()) {
      done.reject(new Error('The search worker failed.'));
    }
    pending.clear();
  };
  // A signed-in reader gets the complete index and cards.
  const source = shared.source ?? ((url) => url);
  const cards = root.getAttribute('data-cards');
  const index = new URL(await source(form.getAttribute('data-search-index')), location.href).href;
  const texts = cards ? new URL(await source(cards), location.href).href : undefined;
  if (isStopped) {
    return;
  }
  worker.postMessage({
    type: 'load',
    core: new URL(`search-core.js${search}`, import.meta.url).href,
    index,
    cards: texts,
  });
  shared.searchProvider = {
    query(text) {
      return new Promise((resolve, reject) => {
        next += 1;
        pending.set(next, { resolve, reject });
        worker.postMessage({ type: 'query', id: next, text, limit: 20 });
      });
    },
  };
}

/**
 * @summary Starts the parts of the enhanced layer that belong to the page: the news and the playground.
 * @returns {void}
 */
function startPage() {
  stopPage();
  let isGone = false;
  stopPage = () => {
    isGone = true;
  };
  void refreshNews();
  // Only a page with examples that can run has the mark, and only a site with a runner server.
  if (document.querySelector('[data-runner] [data-play]')) {
    import('./playground.js')
      .then(({ startPlayground }) => {
        if (!isGone) {
          stopPage = startPlayground({ message: shared.message, addCopy: shared.addCopy });
        }
      })
      .catch((error) => {
        // The examples stay source code.
        console.warn('tsdocurator: the playground did not start.', error);
      });
  }
}

/**
 * @summary Starts the enhanced layer on the document.
 * @description
 * After a sign-in, the complete page takes the place of the document. The base script of that
 * page calls the function again through `window.__TDC__.startEnhanced`, because a browser runs
 * a module only once. In an app, the base script calls it for each page. The document is the
 * same one then, so the kernel and the search worker go on.
 * @returns {Promise<void>}
 */
async function start() {
  if (started === document.documentElement) {
    startPage();
    void signIn?.showSession();
    return;
  }
  started = document.documentElement;
  stops.forEach((stop) => stop());
  stops = [];
  stopSearch();
  delete shared.appearance;
  root = document.documentElement;
  if (shared.signIn) {
    try {
      signIn = await import('./sign-in.js');
      if (await signIn.startSignIn(() => void startSearchWorker())) {
        return;
      }
    } catch (error) {
      // The public pages keep working.
      console.warn('tsdocurator: the sign-in did not start.', error);
    }
  }
  void startSearchWorker();
  startAppearance().catch((error) => {
    // The base layer keeps every option working without WebKrnl.
    console.warn('tsdocurator: the enhanced layer did not start.', error);
  });
  startPage();
}

shared.startEnhanced = start;
void start();
