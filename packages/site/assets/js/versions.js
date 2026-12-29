/**
 * @fileoverview
 * @summary The versions of the site: the picker of the header, the banner of an old version, and the match of a page in another version.
 * @description
 * The script is a classic script, so it runs from `file://` too. It adds
 * `globalThis.TDCVersions` with `nearestPage`, which the build uses for its redirects. On a
 * page, it also does these steps:
 *
 * 1. Read the list of the versions. The copy of the last visit is first, so nothing moves on the
 *    page. A copy that does not have the version of the page is too old, and has no effect. Then
 *    comes `versions.json` (over HTTP) or `versions.js` (from disk).
 * 2. Put a menu in place of the link to `versions.html`. The link stays when the list has
 *    one version, when the list cannot load, and in a browser with no popover.
 * 3. Show a banner on a page of an old release, of a prerelease or of a channel. When the new list
 *    says something else than the copy, the banner changes or goes.
 * 4. Show a note when the address has `?was=<page>`: the reader wanted a page that this
 *    version does not have.
 *
 * ```text
 *   versions.json          <-- every page of every version reads it when it opens
 *   <folder>/data/pages.js <-- a link of the picker reads it, to find the same page
 * ```
 *
 * Pages of an old version use the script of that version with the list of a newer build. So
 * the fields that this script reads never change their meaning.
 * @author MathAid
 */

(function (global) {
  'use strict';

  /**
   * @summary Counts the folders that two paths have in common, from the start.
   * @param {string[]} a The folders of the first path.
   * @param {string[]} b The folders of the second path.
   * @returns {number} The number of folders.
   */
  function sharedFolders(a, b) {
    var count = 0;
    while (count < a.length && count < b.length && a[count] === b[count]) {
      count += 1;
    }
    return count;
  }

  /**
   * @summary Finds a page in the pages of another version, or the page that is nearest to it.
   *
   * @description
   * The steps, in order. The first one that finds a page wins:
   *
   * | Step                                     | Example                                          |
   * | ---------------------------------------- | ------------------------------------------------ |
   * | the same page                            | `api/@x/core/Queue.html`                         |
   * | the symbol of a "Use" page               | `api/@x/core/~use/Queue.html` -> `.../Queue.html` |
   * | a page with the same name in another folder | `api/@x/core/Queue.html` -> `api/@x/state/Queue.html` |
   * | the page of the folder, then of the folder above it | `api/@x/core/index.html`              |
   *
   * A symbol that moved to another module keeps its name. When two folders have the name and
   * both are as near, the function does not guess, and goes to the folder.
   *
   * @param {Record<string, string[]>} pages The pages of the other version: the names with no
   * `.html`, by folder. The folder of the root pages is `''`.
   * @param {string} path The page, relative to the folder of its locale.
   * @returns {string} The path of the page to open. `index.html` when nothing is nearer.
   */
  function nearestPage(pages, path) {
    var has = function (folder, name) {
      return (
        Object.prototype.hasOwnProperty.call(pages, folder) && pages[folder].indexOf(name) >= 0
      );
    };
    var join = function (folder, name) {
      return (folder === '' ? '' : folder + '/') + name + '.html';
    };
    var at = path.lastIndexOf('/');
    var folder = at < 0 ? '' : path.slice(0, at);
    var name = path.slice(at + 1).replace(/\.html$/, '');
    if (has(folder, name)) {
      return path;
    }
    if (/(^|\/)~use$/.test(folder)) {
      folder = folder.replace(/\/?~use$/, '');
      if (has(folder, name)) {
        return join(folder, name);
      }
    }
    var parts = folder === '' ? [] : folder.split('/');
    // The page of a folder has the name of the folder: a module can move too.
    var module = name === 'index';
    var wanted = module ? parts[parts.length - 1] : name;
    var best = null;
    var score = 0;
    var tie = false;
    Object.keys(pages).forEach(function (other) {
      var folders = other.split('/');
      if (parts.length === 0 || folders[0] !== parts[0] || /(^|\/)~use$/.test(other)) {
        return;
      }
      if (
        module ? folders[folders.length - 1] !== wanted || !has(other, name) : !has(other, name)
      ) {
        return;
      }
      var shared = sharedFolders(parts, folders);
      if (shared > score) {
        best = join(other, name);
        score = shared;
        tie = false;
      } else if (shared === score) {
        tie = true;
      }
    });
    if (best !== null && !tie) {
      return best;
    }
    for (var length = parts.length; length > 0; length -= 1) {
      var above = parts.slice(0, length).join('/');
      if (has(above, 'index')) {
        return join(above, 'index');
      }
      // The list of the documents is `resources.html`, beside the folder `resources`.
      if (has(parts.slice(0, length - 1).join('/'), parts[length - 1])) {
        return join(parts.slice(0, length - 1).join('/'), parts[length - 1]);
      }
    }
    return 'index.html';
  }

  /**
   * @summary Makes a page path readable: `api/@x/core/Queue.html` gives `@x/core/Queue`.
   * @param {string} path The page, relative to the folder of its locale.
   * @returns {string} The name.
   */
  function pageName(path) {
    return (
      path
        .replace(/^api\//, '')
        .replace(/\.html$/, '')
        .replace(/\/~use\//, '/')
        .replace(/\/index$/, '') || path
    );
  }

  global.TDCVersions = { nearestPage: nearestPage, pageName: pageName };

  if (typeof document === 'undefined') {
    return;
  }

  /** The root element of the page. */
  var root = document.documentElement;

  /** The start of the address of a page: the output folder, relative to the page. An app has its own address here. */
  var base = './';

  /** The start of the address of a file. Only in an app is it not the same as for a page. */
  var files = './';

  /** The version folder of the page. */
  var here = '';

  /** The path of the page, relative to the folder of its locale. */
  var page = 'index.html';

  /** The language of the page. */
  var locale = '';

  /** Removes the listeners of the page, when it goes away. */
  var life = new AbortController();

  /** The list of the versions, after the first page of the document has it. */
  var freshList = null;

  /** The list that the page shows now. A late answer for another list changes nothing. */
  var shownList = null;

  /** The data and the functions that the scripts of the page share. */
  var shared = (global.__TDC__ = global.__TDC__ || {});

  /** The number of releases in the menu. The rest are on the page of the list. */
  var MENU_RELEASES = 12;

  /**
   * @summary Loads a classic script. As in the base script, a sign-in in an app can wait for it.
   * @param {string} url The address.
   * @param {(ok: boolean) => void} then Gets `true` when the script ran.
   * @returns {void}
   */
  function loadScript(url, then) {
    var script = document.createElement('script');
    script.src = url;
    (shared.loads = shared.loads || []).push(
      new Promise(function (done) {
        script.onload = function () {
          then(true);
          done();
        };
        script.onerror = function () {
          then(false);
          done();
        };
      }),
    );
    document.head.appendChild(script);
  }

  /** The functions that wait for the pages of a version, by folder. */
  var waiting = {};

  /**
   * @summary Loads the pages of a version once.
   * @param {object} entry The version.
   * @param {(pages: Record<string, string[]> | null) => void} then Gets the pages, or `null` when they cannot load.
   * @returns {void}
   */
  function loadPages(entry, then) {
    var known = function () {
      var data = shared.pages && shared.pages[entry.folder];
      return data && data.pages ? data.pages : null;
    };
    if (known()) {
      then(known());
      return;
    }
    if (waiting[entry.folder]) {
      waiting[entry.folder].push(then);
      return;
    }
    waiting[entry.folder] = [then];
    var url =
      files +
      encodeURIComponent(entry.folder) +
      '/data/pages.js?v=' +
      encodeURIComponent(entry.build || '');
    var load = function (address) {
      loadScript(address, function () {
        var all = waiting[entry.folder];
        delete waiting[entry.folder];
        all.forEach(function (each) {
          each(known());
        });
      });
    };
    // A signed-in reader gets the list with the protected pages.
    if (shared.source) {
      shared.source(url).then(load);
    } else {
      load(url);
    }
  }

  /**
   * @summary Returns the locale of a version for this reader: the language of the page, else the source language of the version.
   * @param {object} entry The version.
   * @returns {string} The locale.
   */
  function localeOf(entry) {
    return entry.locales.indexOf(locale) >= 0 ? locale : entry.locales[0];
  }

  /**
   * @summary Returns the address of the page in another version.
   * @param {object} entry The version.
   * @param {Record<string, string[]> | null} pages The pages of the version, when they are there.
   * @returns {string} The address. The same page when the pages are not there.
   */
  function addressIn(entry, pages) {
    var target = pages ? nearestPage(pages, page) : page;
    return (
      base +
      // Not encodeURIComponent: the links of the pages have "@" as it is, and the tree compares them.
      encodeURI([entry.folder, localeOf(entry), target].join('/')) +
      (target === page
        ? shared.sectionHash
          ? shared.sectionHash()
          : location.hash
        : '?was=' + encodeURIComponent(page))
    );
  }

  /**
   * @summary Makes a link that goes to the page in another version.
   * @description
   * The link finds the page when the reader points at it or moves the focus to it. A click
   * before that waits for the pages of the version. A click that opens a new tab uses the
   * address that the link has by then.
   * @param {object} entry The version.
   * @returns {HTMLAnchorElement} The link.
   */
  function versionLink(entry) {
    var link = document.createElement('a');
    link.href = addressIn(entry, null);
    var pages = null;
    var update = function (found) {
      pages = found;
      link.href = addressIn(entry, pages);
    };
    var warmUp = function () {
      loadPages(entry, update);
    };
    link.addEventListener('pointerenter', warmUp);
    link.addEventListener('focus', warmUp);
    link.addEventListener('click', function (event) {
      if (pages) {
        // The reader can be at another section by now.
        update(pages);
        return;
      }
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      loadPages(entry, function (found) {
        location.href = addressIn(entry, found);
      });
    });
    return link;
  }

  /**
   * @summary Returns the text of a version: `canary (1.2.0)` for a channel, else the version.
   * @param {object} entry The version.
   * @returns {string} The text.
   */
  function labelOf(entry) {
    return entry.kind === 'channel' && entry.version !== entry.folder
      ? entry.folder + ' (' + entry.version + ')'
      : entry.version;
  }

  /**
   * @summary Adds an element with a class and a text.
   * @param {Element} parent The parent.
   * @param {string} tag The name of the element.
   * @param {string} className The class, or `''`.
   * @param {string} [text] The text.
   * @returns {HTMLElement} The element.
   */
  function add(parent, tag, className, text) {
    var element = document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    parent.appendChild(element);
    return element;
  }

  /**
   * @summary Writes a date of the list in the language of the page.
   * @param {string} date The date, `YYYY-MM-DD`.
   * @returns {string} The text.
   */
  function dateText(date) {
    try {
      return new Intl.DateTimeFormat(root.lang, { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(date + 'T00:00:00Z'),
      );
    } catch {
      return date;
    }
  }

  /**
   * @summary Returns the name of a language in that language.
   * @param {string} tag The locale.
   * @returns {string} The name.
   */
  function languageName(tag) {
    try {
      return new Intl.DisplayNames([tag], { type: 'language' }).of(tag) || tag;
    } catch {
      return tag;
    }
  }

  /**
   * @summary Puts the menu of the versions in the header, in place of the link to the list.
   * @param {object} list The list of the versions.
   * @returns {void}
   */
  function showPicker(list) {
    var link = document.querySelector('a.tdc-version');
    var before = document.querySelector('.tdc-version-picker');
    if (!link || !HTMLElement.prototype.togglePopover) {
      return;
    }
    if (before) {
      before.remove();
    }
    link.hidden = list.versions.length > 1;
    if (!link.hidden) {
      return;
    }
    var message = shared.message;
    var picker = document.createElement('div');
    picker.className = 'tdc-version-picker';
    var button = add(picker, 'button', 'tdc-version');
    button.type = 'button';
    link.childNodes.forEach(function (node) {
      button.appendChild(node.cloneNode(true));
    });
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'tdc-version-menu');
    button.setAttribute('popovertarget', 'tdc-version-menu');
    var menu = add(picker, 'div', 'tdc-version-menu');
    menu.id = 'tdc-version-menu';
    menu.setAttribute('popover', 'auto');

    var newest = list.aliases.latest;
    var group = function (kind, title) {
      var entries = list.versions.filter(function (entry) {
        return entry.kind === kind;
      });
      if (kind === 'release') {
        entries = entries.filter(function (entry, index) {
          return index < MENU_RELEASES || entry.folder === here;
        });
      }
      if (entries.length === 0) {
        return;
      }
      var heading = add(menu, 'p', 'tdc-version-group', message(title));
      heading.id = 'tdc-version-' + kind;
      var items = add(menu, 'ul', 'tdc-version-list');
      items.setAttribute('aria-labelledby', heading.id);
      entries.forEach(function (entry) {
        var item = add(items, 'li', '');
        var target = versionLink(entry);
        if (entry.folder === here) {
          target.setAttribute('aria-current', 'true');
        }
        add(target, 'bdi', 'tdc-version-label', labelOf(entry));
        if (entry.folder === newest) {
          add(target, 'span', 'tdc-version-tag', message('version.newest'));
        }
        if (localeOf(entry) !== locale) {
          var language = add(target, 'span', 'tdc-version-tag', languageName(entry.locales[0]));
          language.lang = entry.locales[0];
        }
        if (entry.date) {
          add(target, 'span', 'tdc-version-date', dateText(entry.date));
        }
        item.appendChild(target);
      });
    };
    group('release', 'version.releases');
    group('prerelease', 'version.prereleases');
    group('channel', 'version.channels');
    var all = add(menu, 'a', 'tdc-version-all', message('version.all'));
    all.href = link.href;

    // The menu is in the top layer, so its place comes from the button.
    menu.addEventListener('beforetoggle', function (event) {
      if (event.newState !== 'open') {
        return;
      }
      var place = button.getBoundingClientRect();
      menu.style.top = place.bottom + 6 + 'px';
      menu.style.maxHeight = Math.max(160, window.innerHeight - place.bottom - 16) + 'px';
      if (root.dir === 'rtl') {
        menu.style.left = Math.max(8, place.left) + 'px';
        menu.style.right = 'auto';
      } else {
        menu.style.left = 'auto';
        menu.style.right = Math.max(8, root.clientWidth - place.right) + 'px';
      }
    });
    menu.addEventListener('toggle', function (event) {
      var open = event.newState === 'open';
      button.setAttribute('aria-expanded', String(open));
      // On a narrow screen, the button can be too near the start for the width of the menu.
      var rect = menu.getBoundingClientRect();
      if (open && (rect.left < 8 || rect.right > root.clientWidth - 8)) {
        menu.style.left = '8px';
        menu.style.right = 'auto';
      }
    });
    window.addEventListener(
      'resize',
      function () {
        if (menu.matches(':popover-open')) {
          menu.hidePopover();
        }
      },
      { signal: life.signal },
    );
    link.after(picker);
  }

  /**
   * @summary Puts a banner at the start of the page.
   * @param {string} name The class of the banner.
   * @param {(text: HTMLElement) => void} fill Fills the text.
   * @param {() => void} [closed] Runs when the reader closes the banner.
   * @returns {void}
   */
  function showBanner(name, fill, closed) {
    var before = document.querySelector('.' + name);
    var banner = document.createElement('div');
    banner.className = 'tdc-banner ' + name;
    banner.setAttribute('role', 'note');
    var icon = add(banner, 'span', 'tdc-icon tdc-i-info');
    icon.setAttribute('aria-hidden', 'true');
    fill(add(banner, 'p', ''));
    var close = add(banner, 'button', 'tdc-banner-close');
    close.type = 'button';
    var cross = add(close, 'span', 'tdc-icon tdc-icon-small tdc-i-close');
    cross.setAttribute('aria-hidden', 'true');
    close.appendChild(document.createTextNode(shared.message('notice.close')));
    close.addEventListener('click', function () {
      banner.remove();
      if (closed) {
        closed();
      }
    });
    if (before) {
      before.replaceWith(banner);
      return;
    }
    var skip = document.querySelector('.tdc-skip');
    if (skip) {
      skip.after(banner);
    } else {
      document.body.prepend(banner);
    }
  }

  /**
   * @summary Reads or saves a value of this site. Two sites can share one origin, so the key has the address of the site.
   * @param {string} name The name of the value.
   * @param {string} [value] The value to save.
   * @returns {string | null} The saved value, or `null` when there is none or storage is blocked.
   */
  function stored(name, value) {
    try {
      var key = 'tdc:' + name + ':' + new URL(base, location.href).pathname;
      if (value !== undefined) {
        window.localStorage.setItem(key, value);
      }
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /**
   * @summary Shows the banner of a page that is not of the newest release, and sets the canonical address of the page.
   * @param {object} list The list of the versions.
   * @returns {void}
   */
  function showState(list) {
    // An answer can come after the reader left the page, or after a newer list.
    var signal = life.signal;
    shownList = list;
    // The list of the last visit can show a banner that is not true for the new list.
    document.querySelectorAll('.tdc-version-notice').forEach(function (each) {
      each.remove();
    });
    var find = function (folder) {
      return list.versions.filter(function (entry) {
        return entry.folder === folder;
      })[0];
    };
    var current = find(here);
    var newest = find(list.aliases.latest);
    var canonical = function (entry, language) {
      var link = document.querySelector('link[rel="canonical"]') || document.createElement('link');
      var path = encodeURI([entry.folder, language, page].join('/'));
      link.rel = 'canonical';
      link.href = new URL(base + path, location.href).href;
      document.head.appendChild(link);
    };
    if (!newest) {
      return;
    }
    if (here === newest.folder) {
      canonical(newest, locale);
      return;
    }
    // A site with no release has a newest prerelease, which is not a reason for a banner.
    var release = newest.kind === 'release';
    var closed = here + ' ' + newest.folder;
    var show = function (pages) {
      if (!release || stored('version-notice') === closed) {
        return;
      }
      showBanner(
        'tdc-version-notice',
        function (text) {
          text.appendChild(
            document.createTextNode(
              shared.message('version.is.' + (current ? current.kind : 'release'), {
                version:
                  current && current.kind === 'channel' ? here : (current || {}).version || here,
                latest: newest.version,
              }) + ' ',
            ),
          );
          var link = versionLink(newest);
          var same = !pages || nearestPage(pages, page) === page;
          link.textContent = shared.message(same ? 'version.open' : 'version.openNearest', {
            latest: newest.version,
          });
          text.appendChild(link);
        },
        function () {
          stored('version-notice', closed);
        },
      );
    };
    show(shared.pages && shared.pages[newest.folder] ? shared.pages[newest.folder].pages : null);
    loadPages(newest, function (pages) {
      if (!pages || signal.aborted || shownList !== list) {
        return;
      }
      if (nearestPage(pages, page) !== page) {
        show(pages);
      }
      // A page that the newest release does not have is its own canonical page.
      if (nearestPage(pages, page) === page) {
        canonical(newest, localeOf(newest));
      }
    });
  }

  /**
   * @summary Shows the note of `?was=<page>`, and takes it out of the address.
   * @returns {void}
   */
  function showMissing() {
    // An app can have the page in the query too, as in `?1.0.0/en/index.html?was=tree.html`.
    var note = /[?&]was=([^&]*)/.exec(location.search);
    var was = note ? new URLSearchParams('was=' + note[1]).get('was') : null;
    // The text comes from the address, so only the form of a page path is good.
    if (!was || !/^[\w@.$~+/-]{1,300}\.html$/.test(was)) {
      return;
    }
    showBanner('tdc-missing-notice', function (text) {
      text.textContent = shared.message('version.missing', { page: pageName(was) });
    });
    try {
      history.replaceState(
        history.state,
        '',
        location.pathname + location.search.replace(note[0], '') + location.hash,
      );
    } catch {
      // A browser can refuse this from disk. The address keeps the note.
    }
  }

  /**
   * @summary Tells if a value is a list that this script can read.
   * @param {unknown} list The value.
   * @returns {boolean} `true` for a list of the format 1 with versions.
   */
  function readable(list) {
    return Boolean(
      list && list.format === 1 && list.aliases && list.versions && list.versions.length > 0,
    );
  }

  /**
   * @summary Takes the listeners and the banners of the page away. An app calls it before it shows another page.
   * @returns {void}
   */
  function unmount() {
    life.abort();
    document.querySelectorAll('.tdc-version-notice, .tdc-missing-notice').forEach(function (each) {
      each.remove();
    });
  }

  /**
   * @summary Shows the picker and the banners of the page. The page must be in the document.
   * @returns {void}
   */
  function mount() {
    unmount();
    life = new AbortController();
    var signal = life.signal;
    base = root.getAttribute('data-root') || './';
    files = root.getAttribute('data-files') || base;
    here = root.getAttribute('data-version') || '';
    page = root.getAttribute('data-page') || 'index.html';
    locale = (root.getAttribute('data-prefix') || '').split('/')[1] || root.lang;
    var text = stored('versions');
    var show = function (list) {
      if (readable(list)) {
        showPicker(list);
        showState(list);
      }
    };
    var fresh = function (list) {
      var next = readable(list) ? JSON.stringify(list) : null;
      if (next === null || signal.aborted) {
        return;
      }
      freshList = list;
      if (next !== text) {
        stored('versions', next);
        show(list);
      }
    };
    showMissing();
    // The list of the first page is new enough for the other pages of an app.
    if (freshList) {
      show(freshList);
      return;
    }
    try {
      var last = text === null ? null : JSON.parse(text);
      // A list with no entry for this page is older than the page, so it cannot tell which release
      // is the newest.
      var known =
        readable(last) &&
        last.versions.some(function (entry) {
          return entry.folder === here;
        });
      if (known) {
        show(last);
      } else {
        text = null;
      }
    } catch {
      text = null;
    }
    // The file on the server is new after each build, so the browser must ask for it again.
    if (/^https?:$/.test(location.protocol)) {
      fetch(files + 'versions.json', { cache: 'no-cache' })
        .then(function (response) {
          return response.ok ? response.json() : null;
        })
        .then(fresh)
        .catch(function () {
          // The link to the list stays, or the menu of the last visit.
        });
    } else {
      loadScript(files + 'versions.js', function () {
        fresh(shared.versions);
      });
    }
  }

  if (shared.app) {
    shared.mountVersions = mount;
    shared.unmountVersions = unmount;
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }
})(globalThis);
