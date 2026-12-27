/**
 * @fileoverview
 * @summary The pages of the docs for a framework: it loads them, follows the links, and starts the parts of each page.
 * @description
 * The framework only shows the parts of a page. Everything else is the same as on the static site,
 * because the scripts are the same ones:
 *
 * ```text
 *   a click, the back button --> 1.0.0/en/tree.html.json --> getPage() --> the framework
 *                                                                          |
 *   search, cards, menus, versions <-- the scripts of the site <-- mounted()
 * ```
 *
 * A page of another version, another language or another build has other scripts, so the browser
 * loads the document again for it.
 *
 * On a site with a sign-in, the record of a protected page only asks for it. `sign-in.js` gets the
 * complete record from the content server, and shows the page again after a sign-in.
 * @author MathAid
 */

/** The data that the scripts of the page share. */
const shared = globalThis.__TDC__ ?? {};

/** The parts of `boot.js`. */
const app = shared.app;

/** The attributes that hold an address in the HTML of a page. */
const ADDRESSES = ['href', 'src', 'action', 'poster', 'data-search-index', 'data-environment'];

/** The attributes of the root element that hold an address. */
const ROOT_ADDRESSES = new Set(['data-guide', 'data-cards']);

/** The number of pages that the client keeps. */
const KEPT_PAGES = 30;

/** The number of redirects that one address can have. */
const MOST_REDIRECTS = 5;

/** The name of the scroll positions in the session storage. */
const POSITIONS = 'tdc:positions';

/** The elements that scroll on their own. */
const SCROLLERS = ['.tdc-layout', '#main', '#tdc-nav', '#tdc-rail'];

/** The functions that wait for a new page. */
const listeners = new Set();

/** The records of the last pages, by path. */
const records = new Map();

/** The scroll positions of the entries of the history, by their id. */
let positions = {};

/** The page that the framework shows. */
let page = null;

/** The page whose parts work. */
let mountedPage = null;

/** `true` when the page has parts that need the scripts. The list of the versions has none. */
let hasParts = false;

/** The page that the address names. It is not the page that shows when the site does not have it. */
let shown = null;

/** The page that still loads, and how the reader goes there. */
let coming = null;

/** The version, the language and the build of the document, after the first page. */
let loaded = {};

/** The font style sheet that the document asked for. */
let fonts = '';

/** The names of the data attributes that the page has on the root element. */
let attributes = [];

/** The id of the entry of the history. */
let entry = '';

/** What to do when the page is in the document. */
let place = () => {};

/** The number of the last navigation. An older one stops when it finds another number. */
let turn = 0;

/**
 * @summary Makes an id for an entry of the history.
 * @returns {string} The id.
 */
function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * @summary Changes an address of a page file to an address of the app.
 * @param {string} value The address, relative to the page.
 * @param {string} path The path of the page.
 * @returns {string} The address. A web address and an anchor stay as they are.
 */
function addressOf(value, path) {
  if (value === '' || value.startsWith('#') || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) {
    return value;
  }
  const url = new URL(value, `http://docs.invalid/${path}`);
  const target = url.pathname.slice(1);
  const isPage = target.endsWith('.html') && !/^[^/]+\/(?:assets|data|files)\//.test(target);
  return `${isPage ? app.root : app.files}${target}${url.search}${url.hash}`;
}

/**
 * @summary Changes the addresses in the HTML of a page. The browser loads nothing for it.
 * @param {string} html The HTML.
 * @param {string} path The path of the page.
 * @returns {string} The HTML.
 */
function withAddresses(html, path) {
  const holder = document.createElement('template');
  holder.innerHTML = html;
  for (const element of holder.content.querySelectorAll(
    ADDRESSES.map((name) => `[${name}]`).join(),
  )) {
    for (const name of ADDRESSES) {
      const value = element.getAttribute(name);
      if (value !== null) {
        element.setAttribute(name, addressOf(value, path));
      }
    }
  }
  // The parser drops the first line break of these elements each time it reads them.
  for (const element of holder.content.querySelectorAll('pre, textarea')) {
    if (element.textContent.startsWith('\n')) {
      element.prepend('\n');
    }
  }
  return holder.innerHTML;
}

/**
 * @summary Makes the page for the framework from its record.
 * @param {object} record The record.
 * @returns {import('./client.js').IDocsPage} The page.
 */
function pageOf(record) {
  const html = (text) => withAddresses(text, record.path);
  const region = (part) => (part ? { label: part.label, html: html(part.html) } : null);
  return {
    key: newId(),
    path: record.path,
    lang: record.lang,
    dir: record.dir,
    title: record.title,
    layoutClass: `tdc-layout${record.layout === 'page' ? '' : ` tdc-layout-${record.layout}`}`,
    skip: record.skip,
    notice: html(record.notice),
    header: html(record.header),
    bar: region(record.bar),
    sidebar: region(record.sidebar),
    main: html(record.main),
    rail: region(record.rail),
    social: region(record.social),
  };
}

/**
 * @summary Loads the record of a page. The last pages stay in memory.
 * @param {string} path The path of the page.
 * @returns {Promise<object | null>} The record, or `null` when the site does not have the page.
 */
function load(path) {
  let record = records.get(path);
  if (record === undefined) {
    // boot.js asked for the first page already.
    record = app.first?.path === path ? app.first.record : app.record(path);
    app.first = undefined;
    // A signed-in reader gets the complete page of the content server.
    record = record.then((own) => (shared.complete === undefined ? own : shared.complete(own)));
    record.then(
      (own) => {
        if (shared.complete !== undefined && own?.attributes?.['data-locked'] !== undefined) {
          // The content server did not give the page. The next visit asks it again.
          records.delete(path);
        }
      },
      () => records.delete(path),
    );
  }
  records.delete(path);
  records.set(path, record);
  if (records.size > KEPT_PAGES) {
    records.delete(records.keys().next().value);
  }
  return record;
}

/**
 * @summary Returns the path of the page that says that the site does not have an address.
 * @param {string} path The path that the site does not have.
 * @returns {Promise<string>} The path, in the version and the language of the address when the site has them.
 */
async function missingPath(path) {
  const [folder, locale] = path.split('/');
  const own = `${folder}/${locale}/404.html`;
  if (folder in app.builds && (await load(own)) !== null) {
    return own;
  }
  const start = await load('index.html');
  return start === null ? own : targetOf(start).replace(/[^/]+$/, '404.html');
}

/**
 * @summary Returns the target of a redirect. The root of the site leads to the language of the reader.
 * @param {object} record The record of the redirect.
 * @returns {string} The path of the target.
 */
function targetOf(record) {
  const locales = Object.entries(record.locales ?? {});
  for (const wanted of navigator.languages ?? []) {
    const name = wanted.toLowerCase();
    const same =
      locales.find(([locale]) => locale.toLowerCase() === name) ??
      locales.find(([locale]) => locale.toLowerCase().split('-')[0] === name.split('-')[0]);
    if (same !== undefined) {
      return same[1];
    }
  }
  return record.redirect;
}

/**
 * @summary Follows the redirects of an address.
 * @param {{ path: string, query: string, hash: string }} first The page of the address.
 * @returns {Promise<{ route: { path: string, query: string, hash: string }, record: object | null }>} The page at the end, and its record.
 */
async function follow(first) {
  let route = first;
  let record = await load(route.path);
  for (let count = 0; record?.redirect !== undefined && count < MOST_REDIRECTS; count += 1) {
    route = {
      path: targetOf(record),
      query: record.was === undefined ? route.query : `?was=${encodeURIComponent(record.was)}`,
      // The section is on the page that the reader wanted.
      hash: record.was === undefined ? route.hash : '',
    };
    record = await load(route.path);
  }
  return { route, record: record?.redirect === undefined ? record : null };
}

/**
 * @summary Tells if a page needs another document: its scripts are not the ones that run.
 * @param {object} record The record of the page.
 * @returns {boolean} `true` for another version, language or build.
 */
function needsDocument(record) {
  const { 'data-prefix': prefix, 'data-build': build } = record.attributes;
  return (
    (loaded.style !== undefined && loaded.style !== record.styles[0]) ||
    (loaded.prefix !== undefined &&
      prefix !== undefined &&
      (loaded.prefix !== prefix || loaded.build !== build))
  );
}

/**
 * @summary Loads the styles and the scripts of a page.
 * @param {object} record The record of the page.
 * @returns {Promise<void>} Resolves when they are there. A file that does not load does not stop the page.
 */
async function loadFiles(record) {
  if (record.fonts && record.fonts !== fonts) {
    fonts = record.fonts;
    // The page does not wait for the font server.
    app.load(record.fonts, true).catch(() => {});
  }
  const files = await Promise.allSettled([
    ...record.styles.map((path) => app.load(app.files + path, true)),
    ...record.scripts.map((path) => app.load(app.files + path)),
  ]);
  if (record.lockedScripts !== undefined) {
    // The complete data takes the place of the public data, so it must come after it.
    await Promise.allSettled(shared.loads);
    files.push(
      ...(await Promise.allSettled(
        record.lockedScripts.map(async (path) => app.load(await shared.file(path))),
      )),
    );
  }
  for (const { reason } of files.filter((file) => file.status === 'rejected')) {
    console.warn('tsdocurator:', reason.message);
  }
  loaded = {
    ...loaded,
    style: record.styles[0],
    ...(record.attributes['data-prefix'] === undefined
      ? {}
      : { prefix: record.attributes['data-prefix'], build: record.attributes['data-build'] }),
  };
}

/** The addresses of the favicons that are in the head now. */
let shownIcons = '';

/**
 * @summary Writes the favicon of a page into the head. A page with no favicon keeps the one of your project.
 * @param {Array<{ path: string, build: string, type: string, sizes?: string, scheme?: string }>} [icons] The favicon, or one for each color scheme.
 * @returns {void}
 */
function setIcons(icons = []) {
  const addresses = icons.map((icon) => `${app.files}${icon.path}?v=${icon.build}`);
  if (icons.length === 0 || addresses.join() === shownIcons) {
    return;
  }
  shownIcons = addresses.join();
  document.head.querySelectorAll('link[rel~="icon"]').forEach((link) => link.remove());
  // New elements, because some browsers do not load a link again after its address changes.
  const links = icons.map((icon, index) => {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.type = icon.type;
    link.href = addresses[index];
    if (icon.sizes !== undefined) {
      link.setAttribute('sizes', icon.sizes);
    }
    if (icon.scheme !== undefined) {
      link.dataset.scheme = icon.scheme;
      link.media = `(prefers-color-scheme: ${icon.scheme})`;
    }
    return link;
  });
  // The theme script keeps the link for the colors of the system. The one of an old version does not.
  if (window.__TDC__.icons === undefined) {
    document.head.append(...links);
  } else {
    window.__TDC__.icons(links);
  }
}

/**
 * @summary Writes the language, the title and the data attributes of a page into the document.
 * @param {object} record The record of the page.
 * @returns {void}
 */
function setDocument(record) {
  const root = document.documentElement;
  root.lang = record.lang;
  root.dir = record.dir;
  document.title = record.title;
  setIcons(record.icons);
  for (const name of attributes) {
    root.removeAttribute(name);
  }
  const values = Object.entries(record.attributes).map(([name, value]) => [
    name,
    ROOT_ADDRESSES.has(name) ? addressOf(value, record.path) : value,
  ]);
  if (values.length > 0) {
    values.push(['data-root', app.root], ['data-files', app.files]);
  }
  for (const [name, value] of values) {
    root.setAttribute(name, value);
  }
  attributes = values.map(([name]) => name);
  for (const element of document.head.querySelectorAll(
    'link[rel="canonical"], link[rel="alternate"][hreflang], meta[name="robots"][data-tsdocurator]',
  )) {
    element.remove();
  }
  if (record.attributes['data-locked'] !== undefined) {
    // A search engine must not list a page that only asks for a sign-in.
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    robots.dataset.tsdocurator = '';
    document.head.append(robots);
  }
  for (const [locale, path] of Object.entries(record.alternates)) {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = locale;
    link.href = app.root + path;
    document.head.append(link);
  }
}

/**
 * @summary Saves the scroll positions of the page for the entry of the history.
 * @returns {void}
 */
function keepPositions() {
  if (page !== null) {
    positions[entry] = SCROLLERS.map((name) => document.querySelector(name)?.scrollTop ?? 0);
  }
}

/**
 * @summary Sets the scroll positions of the page.
 * @param {readonly number[]} saved The positions.
 * @returns {void}
 */
function setPositions(saved) {
  SCROLLERS.forEach((name, index) => {
    const element = document.querySelector(name);
    if (element !== null) {
      element.scrollTop = saved[index] ?? 0;
    }
  });
}

/**
 * @summary Shows the target of the address, as after the load of a document.
 * @description `history.pushState` does not change the target of the document, and the drawers and the styles use `:target`.
 * @returns {void}
 */
function showTarget() {
  const { state } = history;
  location.replace(location.href);
  history.replaceState(state, '');
}

/**
 * @summary Says the title of a new page to a screen reader. The load of a document does it for a static site.
 * @param {string} title The title.
 * @returns {void}
 */
function announce(title) {
  let status = document.getElementById('tdc-page-status');
  if (status === null) {
    status = document.createElement('p');
    status.id = 'tdc-page-status';
    status.className = 'tdc-visually-hidden';
    status.setAttribute('role', 'status');
    document.body.append(status);
  }
  status.textContent = title;
}

/**
 * @summary Shows a page.
 * @param {{ path: string, query: string, hash: string, address?: string }} wanted The page of the address. `address` is for an address that no page can have.
 * @param {'push' | 'replace' | 'back' | 'again'} way How the reader goes there: a link, a redirect, or the history. `again` is the same page, which has more now.
 * @returns {Promise<void>} Resolves when the framework has the page.
 */
async function show(wanted, way) {
  turn += 1;
  const own = turn;
  const isFirst = page === null;
  const isAgain = way === 'again';
  const isOld = () => own !== turn;
  coming = { wanted, way };
  const slow = setTimeout(() => {
    if (!isOld()) {
      document.documentElement.setAttribute('data-loading', '');
    }
  }, 200);
  try {
    const { route, record: found } = await follow(wanted);
    const record = found ?? (await load(await missingPath(route.path)));
    if (isOld()) {
      return;
    }
    if (record === null) {
      throw new Error(`There is no file for ${route.path}. Build the docs of the app again.`);
    }
    const address = route.address ?? `${app.root}${route.path}${route.query}${route.hash}`;
    if (needsDocument(record)) {
      if (location.href === address) {
        location.reload();
      } else {
        location.assign(address);
      }
      return;
    }
    await loadFiles(record);
    if (isOld()) {
      return;
    }

    // The reader can scroll until the new page is there.
    const before = page;
    const sidebar = document.querySelector('#tdc-nav')?.scrollTop ?? 0;
    if (way !== 'back') {
      keepPositions();
    }
    const known = history.state?.tdc;
    entry = way === 'push' || known === undefined ? newId() : known;
    history[way === 'push' ? 'pushState' : 'replaceState']({ tdc: entry }, '', address);
    // The page that asked for a sign-in had no place to return to.
    const wasLocked = document.documentElement.hasAttribute('data-locked');
    const isReturn = isFirst || way === 'back' || (isAgain && !wasLocked);
    const saved = isReturn ? positions[entry] : undefined;

    shared.unmount?.();
    shared.unmountVersions?.();
    setDocument(record);
    hasParts = record.attributes['data-prefix'] !== undefined;
    shown = route;
    page = pageOf(record);
    place = () => {
      if (route.hash !== '') {
        showTarget();
      }
      if (saved !== undefined) {
        setPositions(saved);
      } else if (!isFirst && route.hash === '') {
        // The symbols of a module stay in their place when the reader goes from one to another.
        const folder = (path) => path.replace(/[^/]+$/, '');
        setPositions([0, 0, folder(before.path) === folder(record.path) ? sidebar : 0, 0]);
      }
      if (!isFirst && (!isAgain || before.title !== record.title)) {
        announce(record.title);
      }
      // After a sign-in, sign-in.js moves the focus. A session that comes back does not move it.
      if (!isFirst && !isAgain && route.hash === '') {
        document.getElementById('main')?.focus({ preventScroll: true });
      }
    };
    for (const listener of listeners) {
      listener();
    }
  } catch (error) {
    if (isOld()) {
      return;
    }
    if (isAgain) {
      console.warn('tsdocurator:', error);
      return;
    }
    if (!isFirst) {
      // The browser shows its own page for a problem of the network.
      location.assign(`${app.root}${wanted.path}${wanted.query}${wanted.hash}`);
      return;
    }
    console.error('tsdocurator:', error);
    document.body.append('The docs did not load. See the console of the browser.');
  } finally {
    clearTimeout(slow);
    if (!isOld()) {
      coming = null;
      document.documentElement.removeAttribute('data-loading');
    }
  }
}

/**
 * @summary Shows the page again after a sign-in, when it has more for the reader. `sign-in.js` calls it as `app.refresh`.
 * @param {boolean} isNew `true` when the reader signed in on this page. `false` for a session that comes back.
 * @returns {Promise<boolean>} `true` when the framework gets a page, so its parts start again.
 */
async function refresh(isNew) {
  records.clear();
  if (coming !== null) {
    await show(coming.wanted, coming.way);
    return true;
  }
  const root = document.documentElement;
  const hasMore = root.hasAttribute('data-locked') || root.hasAttribute('data-has-more');
  if (shown === null || !(isNew || hasMore)) {
    return false;
  }
  const here = app.routeOf(location.href);
  await show(here?.path === shown.path ? here : shown, 'again');
  return true;
}

/**
 * @summary Returns the page that a click on a link opens in the app.
 * @param {Event} event The event of a pointer or of the keyboard.
 * @returns {{ path: string, query: string, hash: string } | null} The page, or `null` when the browser must follow the link.
 */
function linkRoute(event) {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (
    link === null ||
    (link.target !== '' && link.target !== '_self') ||
    link.hasAttribute('download')
  ) {
    return null;
  }
  return app.routeOf(link.href);
}

/**
 * @summary Follows a link in the app, in place of the browser.
 * @param {MouseEvent} event The click.
 * @returns {void}
 */
function onClick(event) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const route = linkRoute(event);
  // The browser goes to a section of the same page.
  if (route === null || (route.path === shown?.path && route.hash !== '')) {
    return;
  }
  event.preventDefault();
  void show(route, route.path === shown?.path ? 'replace' : 'push');
}

/**
 * @summary Opens the page of a form in the app: the index, when the search finds nothing.
 * @param {SubmitEvent} event The event.
 * @returns {void}
 */
function onSubmit(event) {
  const route = event.defaultPrevented ? null : app.routeOf(event.target.action);
  if (route !== null) {
    event.preventDefault();
    void show(route, 'push');
  }
}

/**
 * @summary Shows the page of the address after the back button or the forward button.
 * @returns {void}
 */
function onHistory() {
  const route = app.routeOf(location.href) ?? { path: 'index.html', query: '', hash: '' };
  if (route.path === shown?.path) {
    // Another section of the same page. A page that still loads does not show.
    turn += 1;
    coming = null;
    document.documentElement.removeAttribute('data-loading');
    if (history.state?.tdc === undefined) {
      history.replaceState({ tdc: newId() }, '');
    }
    entry = history.state.tdc;
    return;
  }
  // The page is still the one of the entry that the reader leaves.
  keepPositions();
  void show(route, 'back');
}

/**
 * @summary Loads the page of a link when the pointer stays on it, so a click does not wait.
 * @returns {void}
 */
function loadAhead() {
  let timer = 0;
  const stop = () => clearTimeout(timer);
  document.addEventListener('pointerover', (event) => {
    stop();
    if (navigator.connection?.saveData === true) {
      return;
    }
    const route = linkRoute(event);
    // Another version or language is another document, and can have no page with this address.
    const isNear = loaded.prefix === undefined || route?.path.startsWith(`${loaded.prefix}/`);
    if (route !== null && isNear && route.path !== shown?.path) {
      timer = setTimeout(() => load(route.path).catch(() => {}), 80);
    }
  });
  document.addEventListener('pointerout', stop);
}

/** The docs of this app. The types are in `client.d.ts`. */
export const docs = {
  start() {
    if (app?.routeOf === undefined) {
      throw new Error(
        'index.html must load tsdocurator-data/boot.js before the app. Is the folder public/tsdocurator-data/ there? "tsdocurator build --app" writes it.',
      );
    }
    app.refresh = refresh;
    try {
      positions = JSON.parse(sessionStorage.getItem(POSITIONS)) ?? {};
    } catch {
      // Each page starts at its top.
    }
    window.addEventListener('pagehide', () => {
      keepPositions();
      try {
        const last = Object.entries(positions).slice(-KEPT_PAGES);
        sessionStorage.setItem(POSITIONS, JSON.stringify(Object.fromEntries(last)));
      } catch {
        // The storage is full or blocked.
      }
    });
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('popstate', onHistory);
    loadAhead();
    // An address that no page can have: the root for `?utm=...`, else the page for a missing address.
    const other = app.isQuery
      ? { path: 'index.html', query: '', hash: '' }
      : { path: '-', query: '', hash: '', address: location.href };
    void show(app.routeOf(location.href) ?? other, 'replace');
  },

  getPage: () => page,

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  mounted() {
    // A framework can call it more than once for a page, as React does in its strict mode.
    if (page === null || page === mountedPage) {
      return;
    }
    mountedPage = page;
    if (hasParts) {
      shared.mount?.();
      shared.mountVersions?.();
    }
    place();
  },

  async navigate(address, isReplace = false) {
    const route = app.routeOf(address);
    if (route === null) {
      location.assign(address);
      return;
    }
    await show(route, isReplace ? 'replace' : 'push');
  },
};
