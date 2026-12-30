/**
 * @fileoverview
 * @summary The base script of every page: the banners and the sidebar tree.
 * @description
 * The script is a classic script, not a module, so it runs from `file://` too. The theme
 * script (`theme.js`, from `@tsdocurator/theme`) runs before it and sets the theme before the
 * first paint. This script does these steps when the page is ready:
 *
 * 1. When the page comes from `file://`, show the limited-mode banner with a link to the local-server guide.
 * 2. Make the close button of the icon notice work. Over HTTP, read `assets/icons/map.json`
 *    and hide the notice when no icon comes from `@jetbrains/icons` any more (P-029).
 * 3. Make the module tree of the sidebar from the data in `window.__TDC__.nav`.
 * 4. Show a hover card for a link to a symbol: its kind, name, module and summary. The card
 *    data (`<version>/data/cards.js`) loads the first time the reader points at a link.
 * 5. Give each block of code and each signature a button that copies it.
 *
 * Every page works with no script. The script only adds to the page.
 *
 * A framework project shows many pages in one document. It sets `window.__TDC__.app`, and calls
 * `window.__TDC__.mount()` after each page is in the document. So a function here can run more than
 * one time. It adds its listeners of the document and the window with `listen`, which removes them
 * before the next page.
 * @author MathAid
 */

(function () {
  'use strict';

  /** The root element of the page. */
  var root = document.documentElement;

  /** The start of the address of a page: the output folder, relative to the page. An app has its own address here. */
  var base = './';

  /** The version folder of the page, which has the scripts, the icons and the data. */
  var folder = './';

  /** The end of the address of each file that changes with the build, so an old copy is not used (R-18). */
  var stamp = '';

  /** The folder of the pages of this version and locale, for example `1.0.0/fr`. */
  var prefix = '';

  /** Removes the listeners of the page, when it goes away. */
  var life = new AbortController();

  /**
   * @summary Reads the addresses of the page from the attributes of the root element.
   * @returns {void}
   */
  function readPage() {
    base = root.getAttribute('data-root') || './';
    // The files of an app are not in the same place as its pages.
    var files = root.getAttribute('data-files') || base;
    folder = files + encodeURIComponent(root.getAttribute('data-version') || '') + '/';
    stamp = root.getAttribute('data-build') ? '?v=' + root.getAttribute('data-build') : '';
    prefix = root.getAttribute('data-prefix') || '';
  }

  /**
   * @summary Adds a listener that goes away with the page.
   * @param {EventTarget} target The document, the window or a media query.
   * @param {string} type The name of the event.
   * @param {(event: Event) => void} handler The function.
   * @param {object} [options] More options, such as `capture`.
   * @returns {void}
   */
  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, Object.assign({ signal: life.signal }, options));
  }

  /**
   * @summary The Intl formatters of the page, by kind. One page has one locale, so each is made once.
   * @type {Record<string, object>}
   */
  var formatters = {};

  /**
   * @summary Returns a cached Intl formatter: making one is slow on a phone, and a search renders many messages.
   * @param {string} kind The kind, such as `number` or `cardinal`.
   * @param {() => object} make Makes the formatter.
   * @returns {object} The formatter.
   */
  function intl(kind, make) {
    if (!Object.prototype.hasOwnProperty.call(formatters, kind)) {
      formatters[kind] = make();
    }
    return formatters[kind];
  }

  /**
   * @summary Formats compiled ICU nodes: text, arguments, numbers, plurals and selects.
   * @description
   * The build compiles the UI messages with WebKrnl's ICU engine into plain JSON
   * (`<version>/data/i18n/<locale>.js`). This small renderer formats them on the page, also
   * from `file://` where WebKrnl does not run.
   * @param {Array<string | object>} nodes The compiled nodes.
   * @param {Record<string, unknown>} params The parameters.
   * @param {number | null} pound The number of the nearest plural, for `#`.
   * @returns {string} The text.
   */
  function formatNodes(nodes, params, pound) {
    var locale = root.lang || 'en';
    var number = function (value) {
      try {
        return intl('number', function () {
          return new Intl.NumberFormat(locale);
        }).format(Number(value));
      } catch {
        return String(value);
      }
    };
    var out = '';
    nodes.forEach(function (node) {
      if (typeof node === 'string') {
        out += node;
        return;
      }
      var value = params[node.name];
      if (node.type === 'argument') {
        out += value === undefined || value === null ? '' : String(value);
      } else if (node.type === 'number') {
        out += number(value);
      } else if (node.type === 'pound') {
        out += pound === null ? '#' : number(pound);
      } else if (node.type === 'plural') {
        var count = Number(value) - (node.offset || 0);
        var type = node.ordinal ? 'ordinal' : 'cardinal';
        var rule = intl(type, function () {
          return new Intl.PluralRules(locale, { type: type });
        });
        var chosen =
          node.options['=' + Number(value)] ||
          node.options[rule.select(count)] ||
          node.options.other;
        out += formatNodes(chosen || [], params, count);
      } else if (node.type === 'select') {
        out += formatNodes(node.options[String(value)] || node.options.other || [], params, pound);
      } else if (node.type === 'date' || node.type === 'time') {
        out += new Date(value).toLocaleString(locale);
      }
    });
    return out;
  }

  /**
   * @summary Returns a UI message in the language of the page, as plain text.
   * @param {string} key The key, for example `notice.close`.
   * @param {Record<string, unknown>} [params] The parameters.
   * @returns {string} The text, or the key when the message is missing.
   */
  function message(key, params) {
    var data = window.__TDC__ && window.__TDC__.i18n;
    var compiled = data && data.messages && data.messages[key];
    return compiled ? formatNodes(compiled, params || {}, null) : key;
  }

  /** The values that the browser did not save, by key. They last until the page closes. */
  var unsaved = {};

  /**
   * @summary Reads a saved value, or returns `null` when there is none.
   * @param {string} key The key.
   * @returns {string | null} The value.
   */
  function load(key) {
    if (Object.prototype.hasOwnProperty.call(unsaved, key)) {
      return unsaved[key];
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /**
   * @summary Saves a value, for this page only when storage is not available.
   * @param {string} key The key.
   * @param {string} value The value.
   * @returns {void}
   */
  function save(key, value) {
    try {
      window.localStorage.setItem(key, value);
      delete unsaved[key];
    } catch {
      // Storage is blocked, for example in a private window. The page works without it.
      unsaved[key] = value;
    }
  }

  /**
   * @summary Shows the limited-mode banner when the page comes from disk.
   * @returns {void}
   */
  function showFileBanner() {
    if (location.protocol !== 'file:' || load('tdc:notice:file') === 'closed') {
      return;
    }
    var banner = document.createElement('div');
    banner.className = 'tdc-banner tdc-file-notice';
    banner.setAttribute('role', 'note');
    var text = document.createElement('p');
    text.appendChild(document.createTextNode(message('notice.file') + ' '));
    var link = document.createElement('a');
    link.href = root.getAttribute('data-guide') || '#';
    link.textContent = message('notice.fileLink');
    text.appendChild(link);
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = message('notice.close');
    close.addEventListener('click', function () {
      save('tdc:notice:file', 'closed');
      banner.remove();
    });
    banner.appendChild(text);
    banner.appendChild(close);
    var skip = document.querySelector('.tdc-skip');
    if (skip) {
      skip.after(banner);
    } else {
      document.body.prepend(banner);
    }
  }

  /** Tells if no icon comes from the default set. The first page of the document asks. */
  var ownIcons = null;

  /**
   * @summary Makes the icon notice closable, and hides it when the site no longer uses the default icons.
   * @returns {void}
   */
  function setUpIconNotice() {
    var notice = document.querySelector('.tdc-icons-notice');
    if (!notice) {
      return;
    }
    var close = notice.querySelector('[data-notice="icons"]');
    if (close) {
      close.hidden = false;
      close.addEventListener('click', function () {
        save('tdc:notice:icons', 'closed');
        root.setAttribute('data-icons-notice', 'closed');
      });
    }
    // The map is the record of the icons. A reader of the site can swap icons in it with no
    // rebuild, so check it again. Browsers block fetch from disk, so this runs only over HTTP.
    if (location.protocol === 'file:' || typeof fetch !== 'function') {
      return;
    }
    // One check is enough for all pages of an app.
    ownIcons =
      ownIcons ||
      fetch(folder + 'assets/icons/map.json')
        .then(function (response) {
          return response.ok ? response.json() : null;
        })
        .then(function (map) {
          return (
            map !== null &&
            !Object.keys(map).some(function (name) {
              return map[name] && map[name].source === '@jetbrains/icons';
            })
          );
        })
        .catch(function () {
          // Keep the notice when the map cannot be read.
          return false;
        });
    ownIcons.then(function (hasOwn) {
      if (hasOwn) {
        notice.remove();
      }
    });
  }

  /**
   * @summary Makes a list of tree nodes.
   * @param {Array<{label: string, path?: string, children?: Array<object>}>} nodes The nodes.
   * @param {string} here The URL of the page, to mark the current node.
   * @returns {HTMLUListElement} The list.
   */
  function treeList(nodes, here) {
    var list = document.createElement('ul');
    list.className = 'tdc-tree-list';
    nodes.forEach(function (node) {
      var item = document.createElement('li');
      var label;
      if (node.path) {
        label = document.createElement('a');
        // The paths of the data are relative to the locale folder, so every locale shares it.
        label.href = base + (prefix ? prefix + '/' : '') + node.path;
        if (label.href === here) {
          label.setAttribute('aria-current', 'page');
        }
      } else {
        label = document.createElement('span');
      }
      label.textContent = node.label;
      item.appendChild(label);
      if (node.children && node.children.length > 0) {
        // The toggle is its own control beside the link: a link in a summary is a nested control.
        item.className = 'tdc-branch';
        var details = document.createElement('details');
        var summary = document.createElement('summary');
        var hidden = document.createElement('span');
        hidden.className = 'tdc-visually-hidden';
        hidden.textContent = message('nav.showUnder', { name: node.label });
        summary.appendChild(hidden);
        details.appendChild(summary);
        var children = treeList(node.children, here);
        details.appendChild(children);
        details.open =
          children.querySelector('[aria-current="page"]') !== null ||
          label.getAttribute('aria-current') === 'page';
        item.appendChild(details);
      }
      list.appendChild(item);
    });
    return list;
  }

  /**
   * @summary Fills the module tree of the sidebar from the data of the current project.
   * @returns {void}
   */
  function showTree() {
    var tree = document.getElementById('tdc-tree');
    var data = window.__TDC__ && window.__TDC__.nav;
    if (!tree || !data) {
      return;
    }
    var nodes = data[tree.getAttribute('data-project') || ''];
    if (!nodes) {
      return;
    }
    var title = document.createElement('h2');
    title.textContent = message('nav.modules');
    tree.textContent = '';
    tree.appendChild(title);
    tree.appendChild(treeList(nodes, location.href.split('#')[0]));
    tree.hidden = false;
  }

  /** The hover card element, made on first use. */
  var card = null;

  /** The link that the card describes now. */
  var cardLink = null;

  /** The timer that shows the card after a short wait. */
  var cardTimer = 0;

  /** `true` while the card data loads. */
  var cardsLoading = false;

  /**
   * @summary Returns the card data, when it is loaded.
   * @returns {Record<string, [string, string, string, string]> | undefined} The cards by output path.
   */
  function cardData() {
    return window.__TDC__ && window.__TDC__.cards;
  }

  /**
   * @summary Loads the card data with a classic script, once, and then calls a function.
   * @param {() => void} then The function to call when the data is there.
   * @returns {void}
   */
  function loadCards(then) {
    if (cardData()) {
      then();
      return;
    }
    var url = root.getAttribute('data-cards');
    if (!url || cardsLoading) {
      return;
    }
    cardsLoading = true;
    withSource(url, function (address) {
      addScript(address, then);
    });
  }

  /**
   * @summary Returns the output path that a link points to, the key of the card data.
   * @param {HTMLAnchorElement} link The link.
   * @returns {string | null} The path with its anchor, or `null` for a link out of the site.
   */
  function cardKey(link) {
    var siteUrl = new URL(base, location.href).href;
    if (link.href.indexOf(siteUrl) !== 0) {
      return null;
    }
    try {
      return decodeURIComponent(link.href.slice(siteUrl.length));
    } catch {
      return null;
    }
  }

  /**
   * @summary Hides the hover card.
   * @returns {void}
   */
  function hideCard() {
    window.clearTimeout(cardTimer);
    if (card) {
      card.hidden = true;
    }
    if (cardLink) {
      cardLink.removeAttribute('aria-describedby');
      cardLink = null;
    }
  }

  /**
   * @summary Shows the hover card of a link under it, or above it when there is no room.
   * @param {HTMLAnchorElement} link The link.
   * @returns {void}
   */
  function showCard(link) {
    var key = cardKey(link);
    var data = key === null ? undefined : cardData() && cardData()[key];
    // The data can come after the reader left the page.
    if (!data || !link.isConnected) {
      return;
    }
    if (!card) {
      card = document.createElement('div');
      card.id = 'tdc-card';
      card.className = 'tdc-card';
      card.setAttribute('role', 'tooltip');
      document.body.appendChild(card);
    }
    card.textContent = '';
    var name = document.createElement('p');
    name.className = 'tdc-card-name';
    var icon = document.createElement('span');
    // The kind is a known icon name. The check keeps other text out of the class list.
    icon.className =
      'tdc-icon tdc-icon-small tdc-i-' + (/^[a-z-]+$/.test(data[0]) ? data[0] : 'info');
    icon.setAttribute('aria-hidden', 'true');
    name.appendChild(icon);
    name.appendChild(document.createTextNode(data[1]));
    var place = document.createElement('p');
    place.className = 'tdc-card-place';
    place.textContent = message('card.place', { kind: message('kind.' + data[0]), place: data[2] });
    card.appendChild(name);
    card.appendChild(place);
    if (data[3]) {
      var summary = document.createElement('p');
      summary.className = 'tdc-card-summary';
      summary.textContent = data[3];
      card.appendChild(summary);
    }
    card.hidden = false;
    var rect = link.getBoundingClientRect();
    var top = rect.bottom + 8;
    if (top + card.offsetHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - card.offsetHeight - 8);
    }
    var left = Math.min(Math.max(8, rect.left), window.innerWidth - card.offsetWidth - 8);
    card.style.top = top + 'px';
    card.style.left = Math.max(8, left) + 'px';
    cardLink = link;
    link.setAttribute('aria-describedby', 'tdc-card');
  }

  /**
   * @summary Returns the link of an event target when it can have a card: a link in the main column that is not a section anchor.
   * @param {EventTarget | null} target The event target.
   * @returns {HTMLAnchorElement | null} The link.
   */
  function cardTarget(target) {
    var link = target && target.closest ? target.closest('a[href]') : null;
    if (!link || !link.closest('.tdc-main') || link.closest('.tdc-breadcrumbs')) {
      return null;
    }
    return link.classList.contains('tdc-anchor') ? null : link;
  }

  /**
   * @summary Shows hover cards for links to symbols, on pointer hover and on keyboard focus.
   * @returns {void}
   */
  function setUpCards() {
    var schedule = function (link, wait) {
      window.clearTimeout(cardTimer);
      cardTimer = window.setTimeout(function () {
        loadCards(function () {
          showCard(link);
        });
      }, wait);
    };
    listen(document, 'pointerover', function (event) {
      var link = cardTarget(event.target);
      if (link && event.pointerType !== 'touch' && link !== cardLink) {
        schedule(link, 350);
      }
    });
    listen(document, 'pointerout', function (event) {
      var link = cardTarget(event.target);
      if (link && !link.contains(event.relatedTarget)) {
        hideCard();
      }
    });
    listen(document, 'focusin', function (event) {
      var link = cardTarget(event.target);
      if (link) {
        schedule(link, 0);
      }
    });
    listen(document, 'focusout', hideCard);
    listen(document, 'keydown', function (event) {
      if (event.key === 'Escape') {
        hideCard();
      }
    });
    // The panels scroll, not the window, so listen in the capture phase for any scroll.
    listen(document, 'scroll', hideCard, { capture: true, passive: true });
  }

  /**
   * @summary Shows the tabs of each bar section that fit, and puts the number of the others on its dropdown.
   * @description
   * The current tab always shows. The other tabs show in their order while they fit. A
   * section with no hidden tab shows its dropdown only when the dropdown has more to offer,
   * such as the module tree.
   * @returns {void}
   */
  function fitTabs() {
    var sections = document.querySelectorAll('.tdc-bar-section');
    Array.prototype.forEach.call(sections, function (section) {
      var list = section.querySelector('.tdc-tabs');
      var count = section.querySelector('.tdc-more-count');
      if (!list || !count || list.offsetParent === null) {
        return;
      }
      var items = Array.prototype.slice.call(list.children);
      items.forEach(function (item) {
        item.hidden = false;
      });
      var room = list.clientWidth;
      var current = items.filter(function (item) {
        return item.querySelector('[aria-current]') !== null;
      })[0];
      var used = current ? current.offsetWidth : 0;
      var hidden = 0;
      items.forEach(function (item) {
        if (item === current) {
          return;
        }
        if (used + item.offsetWidth <= room) {
          used += item.offsetWidth;
        } else {
          item.hidden = true;
          hidden += 1;
        }
      });
      count.textContent = hidden > 0 ? '+' + hidden : '';
      count.hidden = hidden === 0;
      if (section.classList.contains('tdc-packages')) {
        section.querySelector('.tdc-more').hidden = hidden === 0;
      }
    });
  }

  /**
   * @summary Closes the open dropdowns of the bar on a click outside them and on Escape, and fits the tabs again on resize.
   * @returns {void}
   */
  function setUpBar() {
    var closeAll = function (except) {
      Array.prototype.forEach.call(document.querySelectorAll('.tdc-more[open]'), function (more) {
        if (more !== except) {
          more.open = false;
        }
      });
    };
    listen(document, 'click', function (event) {
      var more = event.target && event.target.closest ? event.target.closest('.tdc-more') : null;
      closeAll(more);
    });
    listen(document, 'keydown', function (event) {
      if (event.key === 'Escape') {
        closeAll(null);
      }
    });
    // An open menu must stay on the screen. The toggle event does not bubble, so listen in
    // the capture phase.
    listen(
      document,
      'toggle',
      function (event) {
        var more = event.target;
        if (!more.classList || !more.classList.contains('tdc-more') || !more.open) {
          return;
        }
        var menu = more.querySelector('.tdc-more-menu');
        menu.style.transform = '';
        var rect = menu.getBoundingClientRect();
        var shift = 0;
        if (rect.right > window.innerWidth - 8) {
          shift = window.innerWidth - 8 - rect.right;
        } else if (rect.left < 8) {
          shift = 8 - rect.left;
        }
        if (shift !== 0) {
          menu.style.transform = 'translateX(' + shift + 'px)';
        }
      },
      { capture: true },
    );
    var waiting = false;
    listen(window, 'resize', function () {
      if (!waiting) {
        waiting = true;
        window.requestAnimationFrame(function () {
          waiting = false;
          fitTabs();
        });
      }
    });
    fitTabs();
    // Web fonts change the width of the tabs, so fit them again when the fonts are ready.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fitTabs);
    }
  }

  /** The storage key of the WebKrnl appearance, which the theme script and WebKrnl read. */
  var THEME_KEY = 'platform:theme';

  /** The storage key of the options of the tsdocurator layer. */
  var OPTIONS_KEY = 'tdc:appearance';

  /** The options of the tsdocurator layer: the root attribute and the pattern of a value. */
  var OPTIONS = {
    glass: ['data-glass', /^(on|off)$/],
    textStyle: ['data-text-style', /^(regular|italic|bold)$/],
    accent: ['data-accent', /^[a-z][a-z0-9-]*$/],
    surfaces: ['data-surfaces', /^(flat|outlined|raised)$/],
    width: ['data-width', /^(compact|comfort|wide)$/],
  };

  /**
   * The values of the options when nothing is saved. The enhanced layer gets them for an option that
   * the reader takes back, because a WebKrnl setting cannot be `undefined`. An empty accent is the color
   * of the project.
   */
  var DEFAULTS = {
    glass: 'auto',
    textStyle: 'regular',
    accent: '',
    surfaces: 'outlined',
    width: 'wide',
  };

  /**
   * @summary Reads a saved JSON object, or returns an empty object.
   * @param {string} key The storage key.
   * @returns {Record<string, unknown>} The object.
   */
  function loadObject(key) {
    try {
      var value = JSON.parse(load(key) || '{}');
      return value !== null && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  }

  /**
   * @summary Tells if a media query matches.
   * @param {string} query The query.
   * @returns {boolean} `true` when it matches.
   */
  function matches(query) {
    return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  }

  /**
   * @summary Returns the color scheme that the reader chose.
   * @description
   * The attribute of the root cannot tell: the enhanced layer writes `light` or `dark` there
   * for "System" too.
   * @returns {string} `light`, `dark` or `system`.
   */
  function chosenScheme() {
    var scheme = loadObject(THEME_KEY).colorScheme;
    return scheme === 'light' || scheme === 'dark' ? scheme : 'system';
  }

  /**
   * @summary Tells if the page shows the dark theme now.
   * @returns {boolean} `true` for dark.
   */
  function isDark() {
    var scheme = chosenScheme();
    return scheme === 'system' ? matches('(prefers-color-scheme: dark)') : scheme === 'dark';
  }

  /**
   * @summary Tells if the page shows high contrast now: the choice of the reader, else the device.
   * @returns {boolean} `true` for high contrast.
   */
  function isHighContrast() {
    var contrast = loadObject(THEME_KEY).contrast;
    return contrast === 'normal' || contrast === 'more'
      ? contrast === 'more'
      : matches('(prefers-contrast: more)');
  }

  /**
   * @summary Tells if the page can show shadows and glass now. High contrast has none, and a contrast theme of Windows takes them away (Q-43).
   * @returns {boolean} `true` for shadows and glass.
   */
  function hasEffects() {
    return !isHighContrast() && !matches('(forced-colors: active)');
  }

  /**
   * @summary Returns the contrast to save for a choice of the reader.
   * @description
   * The script does not save a choice that is the same as the device. The page then follows the
   * device, also after a later change, such as a contrast theme in Windows.
   * @param {boolean} isHigh `true` when the reader wants high contrast.
   * @returns {string} `system`, `more` or `normal`.
   */
  function contrastFor(isHigh) {
    if (isHigh === matches('(prefers-contrast: more)')) {
      return 'system';
    }
    return isHigh ? 'more' : 'normal';
  }

  /**
   * @summary Tells if the page shows liquid glass now: the saved choice, else on in the dark theme.
   * @description
   * High contrast has no glass. A device that asks for less transparency has it only when the
   * reader turns it on.
   * @returns {boolean} `true` for glass.
   */
  function hasGlass() {
    var glass = root.getAttribute('data-glass');
    return (
      hasEffects() &&
      (glass ? glass === 'on' : isDark() && !matches('(prefers-reduced-transparency: reduce)'))
    );
  }

  /**
   * @summary Applies the WebKrnl appearance to the page, as the theme script does at load.
   * @param {Record<string, unknown>} theme The saved appearance.
   * @returns {void}
   */
  function applyTheme(theme) {
    if (theme.colorScheme === 'light' || theme.colorScheme === 'dark') {
      root.setAttribute('data-color-scheme', theme.colorScheme);
    } else {
      root.removeAttribute('data-color-scheme');
    }
    if (theme.contrast === 'normal' || theme.contrast === 'more') {
      root.setAttribute('data-contrast', theme.contrast);
    } else {
      root.removeAttribute('data-contrast');
    }
    var tokens = (window.__TDC__ && window.__TDC__.fontTokens) || {};
    var scale = typeof theme.fontScale === 'number' ? theme.fontScale : 1;
    Object.keys(tokens).forEach(function (name) {
      var property = '--ds-' + name.replace(/\./g, '-');
      var size = /^(-?\d*\.?\d+)(rem|em|px)$/.exec(tokens[name]);
      if (size && scale !== 1) {
        root.style.setProperty(property, Number((Number(size[1]) * scale).toFixed(4)) + size[2]);
      } else {
        root.style.removeProperty(property);
      }
    });
  }

  /**
   * @summary Applies the options of the tsdocurator layer as root attributes.
   * @param {Record<string, unknown>} options The saved options.
   * @returns {void}
   */
  function applyOptions(options) {
    Object.keys(OPTIONS).forEach(function (name) {
      var value = options[name];
      if (typeof value === 'string' && OPTIONS[name][1].test(value)) {
        root.setAttribute(OPTIONS[name][0], value);
      } else {
        root.removeAttribute(OPTIONS[name][0]);
      }
    });
  }

  /**
   * @summary Saves changes of the appearance, applies them, and passes them to the enhanced layer when it runs.
   * @param {Record<string, unknown>} themeChanges Changes of the WebKrnl appearance.
   * @param {Record<string, unknown>} optionChanges Changes of the tsdocurator options. `undefined` removes an option.
   * @returns {void}
   */
  function change(themeChanges, optionChanges) {
    var theme = Object.assign(loadObject(THEME_KEY), themeChanges);
    var options = Object.assign(loadObject(OPTIONS_KEY), optionChanges);
    Object.keys(options).forEach(function (name) {
      if (options[name] === undefined) {
        delete options[name];
      }
    });
    save(THEME_KEY, JSON.stringify(theme));
    save(OPTIONS_KEY, JSON.stringify(options));
    applyTheme(theme);
    applyOptions(options);
    var enhanced = window.__TDC__ && window.__TDC__.appearance;
    if (enhanced) {
      var forward = Object.assign({}, themeChanges);
      Object.keys(optionChanges).forEach(function (name) {
        forward[name] = optionChanges[name] === undefined ? DEFAULTS[name] : optionChanges[name];
      });
      enhanced.set(forward).catch(function () {
        // The page already shows the change, and the base layer saved it.
      });
    }
  }

  /**
   * @summary Shows the saved appearance in the controls of the Appearance panel.
   * @param {HTMLElement} panel The panel.
   * @returns {void}
   */
  function showAppearance(panel) {
    var theme = loadObject(THEME_KEY);
    var options = loadObject(OPTIONS_KEY);
    // A saved accent that this site does not have changes no color, so the first one is the choice.
    var accents = Array.prototype.map.call(
      panel.querySelectorAll('input[data-option="accent"]'),
      function (input) {
        return input.value;
      },
    );
    if (accents.indexOf(options.accent) < 0) {
      options.accent = accents[0];
    }
    Array.prototype.forEach.call(panel.querySelectorAll('input[data-option]'), function (input) {
      var name = input.getAttribute('data-option');
      if (name === 'fontScale') {
        input.value = String(typeof theme.fontScale === 'number' ? theme.fontScale : 1);
      } else if (name === 'colorScheme') {
        input.checked = input.value === chosenScheme();
      } else if (input.type === 'radio') {
        var picked = options[name] || DEFAULTS[name];
        if (name === 'surfaces' && !hasEffects()) {
          // A raised surface with no shadow is an outlined one. The saved choice comes back later.
          picked = picked === 'raised' ? 'outlined' : picked;
          input.disabled = input.value === 'raised';
        } else {
          input.disabled = false;
        }
        input.checked = input.value === picked;
      } else if (name === 'glass') {
        input.checked = hasGlass();
        // The reader cannot turn off the forced colors of the device here.
        input.disabled = matches('(forced-colors: active)');
      } else if (name === 'contrast') {
        input.checked = isHighContrast();
      }
    });
  }

  /**
   * @summary Shows the Appearance panel and makes its controls work.
   * @description
   * Liquid glass and high contrast cannot be on together: turning one on turns the other
   * off. "System" follows the device for the color scheme and for the contrast (Q-41). Other tabs
   * of the site follow the changes.
   * @returns {void}
   */
  function setUpAppearance() {
    var panel = document.querySelector('.tdc-appearance');
    if (!panel) {
      return;
    }
    panel.hidden = false;
    showAppearance(panel);
    panel.addEventListener('change', function (event) {
      var input = event.target;
      var name = input.getAttribute && input.getAttribute('data-option');
      if (!name) {
        return;
      }
      if (name === 'fontScale') {
        change({ fontScale: Number(input.value) }, {});
      } else if (name === 'colorScheme') {
        change(
          input.value === 'system'
            ? { colorScheme: 'system', contrast: 'system' }
            : { colorScheme: input.value },
          {},
        );
      } else if (input.type === 'radio') {
        var picked = {};
        picked[name] = input.value;
        change({}, picked);
      } else if (name === 'glass') {
        change(input.checked ? { contrast: contrastFor(false) } : {}, {
          glass: input.checked ? 'on' : 'off',
        });
      } else if (name === 'contrast') {
        change({ contrast: contrastFor(input.checked) }, input.checked ? { glass: 'off' } : {});
      }
      showAppearance(panel);
    });
    // The text size changes while the reader drags the slider.
    panel.addEventListener('input', function (event) {
      if (event.target.getAttribute && event.target.getAttribute('data-option') === 'fontScale') {
        applyTheme(Object.assign(loadObject(THEME_KEY), { fontScale: Number(event.target.value) }));
      }
    });
    var reset = panel.querySelector('[data-option-reset]');
    if (reset) {
      reset.addEventListener('click', function () {
        change(
          { colorScheme: 'system', contrast: 'system', fontScale: 1 },
          {
            glass: undefined,
            textStyle: undefined,
            accent: undefined,
            surfaces: undefined,
            width: undefined,
          },
        );
        showAppearance(panel);
      });
    }
    listen(window, 'storage', function (event) {
      if (event.key === THEME_KEY) {
        applyTheme(loadObject(THEME_KEY));
      } else if (event.key === OPTIONS_KEY) {
        applyOptions(loadObject(OPTIONS_KEY));
      }
      showAppearance(panel);
    });
    [
      '(prefers-color-scheme: dark)',
      '(prefers-contrast: more)',
      '(forced-colors: active)',
      '(prefers-reduced-transparency: reduce)',
    ].forEach(function (query) {
      if (typeof window.matchMedia === 'function') {
        listen(window.matchMedia(query), 'change', function () {
          showAppearance(panel);
        });
      }
    });
  }

  /**
   * @summary Writes the import map of the modules of a version.
   * @description
   * A server with a strict security policy must name the text by its hash. So the text depends only on
   * the parameters, and the function uses nothing from outside.
   * @param {string} folder The address of the version folder, from the page.
   * @param {string} stamp The end of the address of a script.
   * @returns {string} The import map, as JSON.
   */
  function importMap(folder, stamp) {
    var scripts = folder + 'assets/js/';
    var vendor = scripts + 'vendor/webkrnl/';
    // A copy of VENDORED_MODULES in packages/site/src/vendor.
    var imports = {
      '@webkrnl/core': vendor + 'core/index.js',
      // Only a site with sign-in has this one.
      '@webkrnl/security/auth': vendor + 'security/auth/index.js',
      '@webkrnl/security/consent': vendor + 'security/consent/index.js',
      '@webkrnl/state/settings': vendor + 'state/settings/index.js',
      '@webkrnl/branding/design-system': vendor + 'branding/design-system/index.js',
      // Only the playground loads this one, and only a site with a runner server has it.
      '@webkrnl/transport/realtime': vendor + 'transport/realtime/index.js',
    };
    // The scripts import each other with no hash in the address, so the map adds it.
    ['news.js', 'playground.js', 'runner-client.js', 'sign-in.js', 'sign-in-handlers.js'].forEach(
      function (name) {
        imports[scripts + name] = scripts + name + stamp;
      },
    );
    return JSON.stringify({ imports: imports });
  }

  /** `true` after the page asked for the enhanced layer. Its module can still load. */
  var enhancedAsked = false;

  /**
   * @summary Loads the enhanced layer over HTTP: an import map for the WebKrnl modules, then `enhanced.js`.
   * @description
   * Browsers block ES modules from `file://`, so the base layer does not try there. A
   * browser with no import maps keeps the base layer.
   * @returns {void}
   */
  function loadEnhanced() {
    if (!/^https?:$/.test(location.protocol)) {
      return;
    }
    if (
      typeof HTMLScriptElement === 'undefined' ||
      !HTMLScriptElement.supports ||
      !HTMLScriptElement.supports('importmap')
    ) {
      return;
    }
    // The page took the place of another one, after a sign-in or in an app. The modules are loaded already.
    if (window.__TDC__.startEnhanced) {
      window.__TDC__.startEnhanced();
      return;
    }
    if (enhancedAsked) {
      return;
    }
    enhancedAsked = true;
    // An app has the map in its document already: a map must come before the first module.
    if (!document.querySelector('script[type="importmap"][data-tsdocurator]')) {
      var map = document.createElement('script');
      map.type = 'importmap';
      map.textContent = importMap(folder, stamp);
      document.head.appendChild(map);
    }
    var module = document.createElement('script');
    module.type = 'module';
    module.src = folder + 'assets/js/enhanced.js' + stamp;
    document.head.appendChild(module);
  }

  /**
   * @summary Opens the folded sections around the target of the address, and shows the target.
   * @description
   * A reader can fold a section. A link to a member in it must still go there.
   * @returns {void}
   */
  function revealTarget() {
    var id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    var target = id ? document.getElementById(id) : null;
    if (!target) {
      return;
    }
    var opened = false;
    for (
      var section = target.closest('details');
      section;
      section = section.parentElement && section.parentElement.closest('details')
    ) {
      if (!section.open && !section.classList.contains('tdc-more')) {
        section.open = true;
        opened = true;
      }
    }
    if (opened) {
      target.scrollIntoView();
    }
  }

  /**
   * @summary Gives the address of a data file: for a signed-in reader, the complete file of the content server.
   * @param {string} url The public address.
   * @param {(address: string) => void} then Gets the address to load.
   * @returns {void}
   */
  function withSource(url, then) {
    if (window.__TDC__.source && url.indexOf('/data/') > 0) {
      window.__TDC__.source(url).then(then);
    } else {
      then(url);
    }
  }

  /**
   * @summary Adds a classic script to the document.
   * @description
   * `window.__TDC__.loads` has a promise for each script, for a sign-in in an app: the complete
   * data must come after the public data.
   * @param {string} address The address of the script.
   * @param {() => void} then The function to call when the script ran.
   * @param {() => void} [failed] The function to call when the script did not load.
   * @returns {void}
   */
  function addScript(address, then, failed) {
    var script = document.createElement('script');
    script.src = address;
    window.__TDC__.loads.push(
      new Promise(function (done) {
        script.onload = function () {
          then();
          done();
        };
        script.onerror = function () {
          if (failed) {
            failed();
          }
          done();
        };
      }),
    );
    document.head.appendChild(script);
  }

  /** The callbacks of the classic scripts that are not ready yet, by URL. */
  var loading = {};

  /**
   * @summary Forgets the public data after a sign-in in an app, so the parts of the page ask for the complete data.
   * @description
   * The module trees stay: a page brings the complete one for its own package.
   * @returns {void}
   */
  function forgetData() {
    loading = {};
    cardsLoading = false;
    ['cards', 'search', 'pages'].forEach(function (name) {
      delete window.__TDC__[name];
    });
  }

  /**
   * @summary Loads a classic script once, and calls a function when it is there.
   * @param {string} url The URL of the script.
   * @param {() => void} then The function to call.
   * @returns {void}
   */
  function loadScript(url, then) {
    if (loading[url] === true) {
      then();
      return;
    }
    if (loading[url]) {
      loading[url].push(then);
      return;
    }
    var waiting = (loading[url] = [then]);
    withSource(url, function (address) {
      addScript(
        address,
        function () {
          loading[url] = true;
          waiting.forEach(function (callback) {
            callback();
          });
        },
        function () {
          delete loading[url];
        },
      );
    });
  }

  /**
   * @summary Shows the symbol search: loads the index on first use, finds names as the reader types, and lists the results as links.
   * @description
   * The engine is `search-core.js`. Over HTTP the enhanced layer runs it in a worker and puts it in
   * `window.__TDC__.searchProvider`. From disk it runs on the page. Arrow keys move between the
   * results, Escape closes them, and `/` or Ctrl+K moves to the field.
   * @returns {void}
   */
  function setUpSearch() {
    var form = document.querySelector('.tdc-search');
    if (!form) {
      return;
    }
    var input = form.querySelector('.tdc-search-input');
    var panel = form.querySelector('.tdc-search-panel');
    var list = form.querySelector('.tdc-search-list');
    var status = document.getElementById('tdc-search-status');
    var opener = document.querySelector('.tdc-search-open');
    var shared = (window.__TDC__ = window.__TDC__ || {});
    var sequence = 0;
    var shown = [];

    /** Finds results on the page, with the index and the engine as classic scripts. */
    var pageProvider = {
      query: function (text) {
        return new Promise(function (resolve) {
          loadScript(folder + 'assets/js/search-core.js' + stamp, function () {
            loadScript(form.getAttribute('data-search-index'), function () {
              resolve(window.TDCSearch.query(shared.search, text, 20));
            });
          });
        });
      },
    };

    var close = function () {
      panel.hidden = true;
    };

    var render = function (results, text) {
      shown = results;
      list.textContent = '';
      var cards = shared.cards || {};
      results.forEach(function (result) {
        var item = document.createElement('li');
        var link = document.createElement('a');
        link.className = 'tdc-search-hit';
        link.href = base + result.path;
        var icon = document.createElement('span');
        icon.className =
          'tdc-icon tdc-icon-small tdc-i-' + (/^[a-z-]+$/.test(result.kind) ? result.kind : 'info');
        icon.setAttribute('aria-hidden', 'true');
        link.appendChild(icon);
        var name = document.createElement('span');
        name.className = 'tdc-search-name';
        if (result.owner) {
          var owner = document.createElement('span');
          owner.className = 'tdc-search-owner';
          owner.textContent = result.owner + '.';
          name.appendChild(owner);
        }
        // Mark the matched parts of the name. Text nodes only, so a name cannot add markup.
        var marks = result.ranges.slice().sort(function (a, b) {
          return a[0] - b[0];
        });
        var at = 0;
        marks.forEach(function (range) {
          if (range[0] < at) {
            return;
          }
          name.appendChild(document.createTextNode(result.name.slice(at, range[0])));
          var mark = document.createElement('mark');
          mark.textContent = result.name.slice(range[0], range[1]);
          name.appendChild(mark);
          at = range[1];
        });
        name.appendChild(document.createTextNode(result.name.slice(at)));
        link.appendChild(name);
        var place = document.createElement('span');
        place.className = 'tdc-search-place';
        place.textContent = message('card.place', {
          kind: message('kind.' + result.kind),
          place: result.place,
        });
        link.appendChild(place);
        // The worker sends the summary. From disk it comes from the card data of the page.
        var card = cards[result.path];
        var text = result.summary || (card && card[3]);
        if (text) {
          var summary = document.createElement('span');
          summary.className = 'tdc-search-summary';
          summary.textContent = text;
          link.appendChild(summary);
        }
        item.appendChild(link);
        list.appendChild(item);
      });
      status.textContent = message('search.results', { count: results.length, query: text });
      panel.hidden = false;
    };

    var run = function () {
      var text = input.value.trim();
      var mine = (sequence += 1);
      if (text === '') {
        close();
        status.textContent = '';
        return;
      }
      var started = window.performance.now();
      var provider = shared.searchProvider || pageProvider;
      provider
        .query(text)
        .catch(function () {
          // The worker failed: search on the page.
          delete shared.searchProvider;
          return pageProvider.query(text);
        })
        .then(function (results) {
          if (mine !== sequence) {
            return;
          }
          render(results, text);
          // The time from the input to the results, for `pnpm check:site`.
          shared.searchTiming = window.performance.now() - started;
          shared.searchCount = (shared.searchCount || 0) + 1;
        });
    };

    var links = function () {
      return Array.prototype.slice.call(list.querySelectorAll('a'));
    };

    var open = function () {
      form.setAttribute('data-open', '');
      input.focus();
    };

    var warm = false;
    var warmUp = function () {
      if (warm) {
        return;
      }
      warm = true;
      // Start the downloads early, so the first results come at once. The worker of the
      // enhanced layer has its own copy of the index, so the page loads it only without one.
      if (!shared.searchProvider) {
        loadScript(folder + 'assets/js/search-core.js' + stamp, function () {});
        loadScript(form.getAttribute('data-search-index'), function () {});
      }
      // From disk, the results take their summaries from the hover-card data of the page.
      // Over HTTP, the worker sends them, so the page does not parse that file while the
      // reader types.
      if (!shared.searchProvider) {
        loadCards(function () {
          if (!panel.hidden && shown.length > 0) {
            render(shown, input.value.trim());
          }
        });
      }
    };
    input.addEventListener('focus', warmUp);
    input.addEventListener('input', function () {
      warmUp();
      run();
    });
    form.addEventListener('submit', function (event) {
      var first = links()[0];
      if (first) {
        event.preventDefault();
        // A click, so an app opens the page with no load of the document.
        first.click();
      }
    });
    form.addEventListener('keydown', function (event) {
      var all = links();
      var index = all.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' && all.length > 0) {
        event.preventDefault();
        all[Math.min(index + 1, all.length - 1)].focus();
      } else if (event.key === 'ArrowUp' && index >= 0) {
        event.preventDefault();
        (index === 0 ? input : all[index - 1]).focus();
      } else if (event.key === 'Escape') {
        close();
        form.removeAttribute('data-open');
        input.focus();
      }
    });
    listen(document, 'click', function (event) {
      if (!form.contains(event.target) && !(opener && opener.contains(event.target))) {
        close();
        form.removeAttribute('data-open');
      }
    });
    if (opener) {
      opener.addEventListener('click', function (event) {
        event.preventDefault();
        open();
      });
    }
    listen(document, 'keydown', function (event) {
      var target = event.target;
      var typing =
        target &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''));
      var shortcut =
        (event.key === '/' && !typing) || ((event.ctrlKey || event.metaKey) && event.key === 'k');
      if (shortcut) {
        event.preventDefault();
        open();
      }
    });
  }

  /**
   * @summary Returns the section of the address, for the same page in another language or version.
   * @description
   * A section has the same id in every language. The id of a translated heading is only on
   * its own page, so the function returns the id of the heading instead.
   * @returns {string} The fragment, with its `#`, or `''`.
   */
  function sectionHash() {
    var hash = location.hash;
    try {
      var target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target && target.classList.contains('tdc-anchor') && target.parentElement) {
        hash = '#' + encodeURIComponent(target.parentElement.id);
      }
    } catch {
      // The address has a malformed escape: keep the hash as it is.
    }
    return hash;
  }

  /**
   * @summary Keeps the section of the page when the reader picks another language.
   * @description
   * With no script, the links go to the start of the page.
   * @returns {void}
   */
  function keepSection() {
    document.querySelectorAll('.tdc-language a[hreflang]').forEach(function (link) {
      link.addEventListener('click', function () {
        link.hash = sectionHash();
      });
    });
  }

  /**
   * @summary Shows the heading of the page at the top of the main part while the reader cannot see the heading itself.
   * @description
   * On a long page, the reader always sees which page it is. The bar is a copy of the heading, so
   * it is hidden from screen readers. An observer tells when the heading leaves the window, so
   * the script does nothing while the reader scrolls.
   * @returns {void}
   */
  function keepHeading() {
    var main = document.getElementById('main');
    var heading = main && main.querySelector('h1');
    if (!heading || !window.IntersectionObserver) {
      return;
    }
    var bar = document.createElement('div');
    bar.className = 'tdc-heading-bar';
    bar.hidden = true;
    bar.setAttribute('aria-hidden', 'true');
    var row = document.createElement('div');
    var title = heading.closest('.tdc-title');
    var icons = title && title.querySelector('.tdc-stack');
    if (icons) {
      row.append(icons.cloneNode(true));
    }
    var name = document.createElement('span');
    name.className = 'tdc-heading-name';
    if (!title || heading.classList.contains('tdc-heading-text')) {
      name.classList.add('tdc-heading-text');
    }
    name.textContent = heading.textContent;
    row.append(name);
    bar.append(row);
    main.prepend(bar);
    var observer;
    // The bar under the header, or the header: with liquid glass, the page goes on under them.
    var sheet = function () {
      return ['.tdc-header', '.tdc-bar'].reduce(function (bottom, part) {
        var element = document.querySelector(part);
        return element ? Math.max(bottom, element.getBoundingClientRect().bottom) : bottom;
      }, 0);
    };
    var observe = function () {
      if (observer) {
        observer.disconnect();
      }
      // On a wide landing page, the part around the main part scrolls.
      var scroller =
        window.getComputedStyle(main).overflowY === 'visible' ? main.parentElement : main;
      observer = new window.IntersectionObserver(
        function (entries) {
          bar.hidden = entries[entries.length - 1].isIntersecting;
        },
        // The window has no end at the bottom, so only a heading that is above it is out of view.
        {
          root: scroller,
          rootMargin:
            -Math.max(0, Math.round(sheet() - scroller.getBoundingClientRect().top)) +
            'px 0px 1000000px 0px',
        },
      );
      observer.observe(heading);
    };
    observe();
    listen(window.matchMedia('(min-width: 1280px)'), 'change', observe);
    // The main part gets another size with another window, and with liquid glass on or off.
    var sizes = window.ResizeObserver && new window.ResizeObserver(observe);
    if (sizes) {
      sizes.observe(main, { box: 'border-box' });
    }
    life.signal.addEventListener('abort', function () {
      observer.disconnect();
      if (sizes) {
        sizes.disconnect();
      }
    });
  }

  /**
   * @summary Makes the `@since` filter of the A–Z index work: it hides the names that an older version had already.
   * @description
   * The build writes the filter hidden, because it needs this script. The value of an option
   * and of `data-since` is the place of the version in the order of the versions, from 1.
   * @returns {void}
   */
  function setUpSince() {
    var filter = document.querySelector('.tdc-since');
    if (!filter) {
      return;
    }
    var select = filter.querySelector('select');
    var status = filter.querySelector('[role="status"]');
    var terms = Array.prototype.slice.call(document.querySelectorAll('.tdc-entries > dt'));
    var apply = function () {
      var from = Number(select.value);
      var shown = 0;
      terms.forEach(function (term) {
        var hide = Number(term.getAttribute('data-since') || 0) < from;
        term.hidden = hide;
        term.nextElementSibling.hidden = hide;
        shown += hide ? 0 : 1;
      });
      document.querySelectorAll('.tdc-index-page > section').forEach(function (section) {
        section.hidden = section.querySelector('dt:not([hidden])') === null;
      });
      status.textContent =
        from === 0 ? '' : message('since.count', { shown: shown, total: terms.length });
    };
    select.addEventListener('change', apply);
    filter.hidden = false;
    // The browser can bring back the choice of the reader when they come back to the page.
    apply();
  }

  /** The time that the result of a copy shows, in milliseconds. */
  var COPY_RESULT_TIME = 2000;

  /** The result that a screen reader read last. See `showCopyResult`. */
  var lastCopyResult = '';

  /** The timers that hide the result of a copy, by button. */
  var copyTimers = new WeakMap();

  /**
   * @summary Copies a text with a hidden text field, the way of before the Clipboard API.
   * @param {string} text The text.
   * @returns {boolean} `true` when the browser copied it.
   */
  function copyWithField(text) {
    var focused = document.activeElement;
    var field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } finally {
      field.remove();
      if (focused) {
        focused.focus({ preventScroll: true });
      }
    }
  }

  /**
   * @summary Puts a text in the clipboard.
   * @description
   * The Clipboard API is only on `https:`, on this computer and in a file. The owner of a site can
   * have it on an `http:` address of an office, so the old way is the fallback.
   * @param {string} text The text.
   * @returns {Promise<void>} Rejects when the browser did not copy the text.
   */
  function copyText(text) {
    var written = navigator.clipboard
      ? navigator.clipboard.writeText(text)
      : Promise.reject(new Error('The page has no clipboard.'));
    return written.catch(function (error) {
      if (!copyWithField(text)) {
        throw error;
      }
    });
  }

  /**
   * @summary Shows the result of a copy beside its button. A screen reader reads the same text.
   * @param {HTMLButtonElement} button The button.
   * @param {boolean} isCopied `false` when the browser did not copy the text.
   * @returns {void}
   */
  function showCopyResult(button, isCopied) {
    var icon = button.firstElementChild;
    var status = button.nextElementSibling;
    var clear = function () {
      button.removeAttribute('data-result');
      icon.classList.replace('tdc-i-copied', 'tdc-i-copy');
      status.textContent = '';
    };
    clearTimeout(copyTimers.get(button));
    clear();
    button.setAttribute('data-result', isCopied ? 'copied' : 'failed');
    if (isCopied) {
      icon.classList.replace('tdc-i-copy', 'tdc-i-copied');
    }
    var text = message(isCopied ? 'copy.copied' : 'copy.failed');
    // VoiceOver does not read the same text two times. A space at the end makes a different text.
    lastCopyResult = text === lastCopyResult ? text + '\u00a0' : text;
    requestAnimationFrame(function () {
      status.textContent = lastCopyResult;
    });
    copyTimers.set(button, setTimeout(clear, COPY_RESULT_TIME));
  }

  /**
   * @summary Returns the name of the button of a block, so that the buttons of a page are not all the same.
   * @param {HTMLElement} pre The block.
   * @returns {string} The name, for example "Copy queue.ts".
   */
  function copyLabel(pre) {
    var figure = pre.closest('figure');
    var file = figure && figure.getAttribute('data-file');
    if (file) {
      return message('copy.file', { file: file });
    }
    if (pre.classList.contains('tdc-signature')) {
      return message('copy.signature');
    }
    var isOutput = figure && figure.matches('.tdc-example-output, .tdc-play-output');
    return message(isOutput ? 'copy.output' : 'copy.code');
  }

  /**
   * @summary Gives a block of code a button that copies it.
   * @description
   * The button is beside the block. In the block, it scrolls with the code, and the playground
   * reads its text as code. The build does not write the button, because it does nothing with no
   * script.
   * @param {HTMLElement} pre The block.
   * @returns {void}
   */
  function addCopy(pre) {
    if (pre.parentElement.classList.contains('tdc-copyable')) {
      return;
    }
    var label = copyLabel(pre);
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'tdc-copy-button';
    button.title = label;
    button.setAttribute('aria-label', label);
    var icon = document.createElement('span');
    icon.className = 'tdc-icon tdc-icon-small tdc-i-copy';
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon);
    var status = document.createElement('span');
    status.className = 'tdc-copy-status';
    status.setAttribute('role', 'status');
    var copy = document.createElement('span');
    copy.className = 'tdc-copy';
    // The block can be in a text with no translation, which has another language.
    copy.lang = root.lang;
    copy.dir = root.dir;
    copy.append(button, status);
    var block = document.createElement('div');
    block.className = 'tdc-copyable';
    pre.before(block);
    block.append(pre, copy);
  }

  /**
   * @summary Gives each block of code and each signature of the page a button that copies it.
   * @returns {void}
   */
  function setUpCopy() {
    document.querySelectorAll('pre.tdc-code, pre.tdc-signature').forEach(addCopy);
    listen(document, 'click', function (event) {
      var button = event.target.closest && event.target.closest('.tdc-copy-button');
      if (!button) {
        return;
      }
      var block = button.closest('.tdc-copyable');
      // The editor of the playground takes the place of the block, and the reader wants their own text.
      var field = block.querySelector('textarea');
      var text = field ? field.value : block.querySelector('pre').textContent;
      copyText(text.replace(/\n+$/, '')).then(
        function () {
          showCopyResult(button, true);
        },
        function () {
          showCopyResult(button, false);
        },
      );
    });
  }

  // A reader with a session does not see the page that asks for a sign-in, while the complete page loads.
  try {
    if (localStorage.getItem('tdc:signed-in') !== null) {
      root.setAttribute('data-signed-in', '');
    }
  } catch {
    // Storage is blocked.
  }

  // The other scripts of the page show UI messages too.
  window.__TDC__ = window.__TDC__ || {};
  window.__TDC__.loads = window.__TDC__.loads || [];
  window.__TDC__.message = message;
  window.__TDC__.sectionHash = sectionHash;
  window.__TDC__.addCopy = addCopy;

  /**
   * @summary Takes the listeners of the page away. An app calls it before it shows another page.
   * @returns {void}
   */
  function unmount() {
    hideCard();
    life.abort();
  }

  /**
   * @summary Makes the parts of the page work. The page must be in the document.
   * @returns {void}
   */
  function mount() {
    unmount();
    life = new AbortController();
    readPage();
    revealTarget();
    listen(window, 'hashchange', revealTarget);
    keepSection();
    keepHeading();
    setUpSince();
    setUpCopy();
    setUpSearch();
    showFileBanner();
    setUpIconNotice();
    showTree();
    setUpCards();
    setUpBar();
    setUpAppearance();
    loadEnhanced();
  }

  if (window.__TDC__.app) {
    window.__TDC__.mount = mount;
    window.__TDC__.unmount = unmount;
    window.__TDC__.forgetData = forgetData;
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }
})();
