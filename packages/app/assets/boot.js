/**
 * @fileoverview
 * @summary The first script of a framework project. It finds the page of the address, and starts to load the theme and the page.
 * @description
 * `index.html` loads this script before the app, as a classic script. The build writes the data of
 * the site in front of it: the newest version, the hash of each version, and the import map.
 *
 * ```text
 *   boot.js   the address --> the version --> the import map, the theme, the base script, the page
 *   client.js the page    --> the framework --> the scripts of the page
 * ```
 *
 * A browser can refuse an import map after the first module, so this work cannot wait for the app.
 * The routing comes from `data-routing` of the script element:
 *
 * | Value     | Address of a page                     | The server                            |
 * | --------- | ------------------------------------- | ------------------------------------- |
 * | `history` | `/docs/1.0.0/en/tree.html`            | sends `index.html` for every address  |
 * | `query`   | `/docs/?1.0.0/en/tree.html`           | needs no rule                         |
 * @author MathAid
 */

(function () {
  'use strict';

  /** The data of the site, which the build wrote in front of this script. The client adds to it. */
  var app = window.__TDC__.app;

  /** The element of this script. */
  var self = document.currentScript;

  /** The files that started to load, by address. */
  var loads = {};

  /** The folder of the pages, the scripts and the styles. */
  app.files = new URL('./', self.src).href;

  /** The folder of the app. */
  app.base = new URL('../', self.src).href;

  /** `true` when the page is in the query of the address. */
  app.isQuery = self.getAttribute('data-routing') === 'query';

  /** The start of the address of every page. */
  app.root = app.base + (app.isQuery ? '?' : '');

  /**
   * @summary Finds the page of an address.
   * @param {string} address The address, such as the `href` of a link.
   * @returns {{ path: string, query: string, hash: string } | null} The path of the page, such as `1.0.0/en/tree.html`, or `null` for an address that is not a page.
   */
  app.routeOf = function (address) {
    var url = new URL(address, location.href);
    var place = url.origin + url.pathname;
    if (place.indexOf(app.base) !== 0 || place.indexOf(app.files) === 0) {
      return null;
    }
    var path = place.slice(app.base.length);
    var query = url.search;
    if (app.isQuery) {
      if (path !== '' && path !== 'index.html') {
        return null;
      }
      var parts = /^\??([^?&]*)(.*)$/.exec(url.search);
      path = parts[1];
      query = parts[2];
    }
    if (path === '' || path.slice(-1) === '/') {
      path += 'index.html';
    }
    return path.slice(-5) === '.html' ? { path: path, query: query, hash: url.hash } : null;
  };

  /**
   * @summary Loads a style sheet or a script, once.
   * @param {string} address The address.
   * @param {boolean} isStyle `true` for a style sheet.
   * @returns {Promise<void>} Resolves when the file is there. It rejects when it does not load.
   */
  app.load = function (address, isStyle) {
    loads[address] =
      loads[address] ||
      new Promise(function (resolve, reject) {
        var element = document.createElement(isStyle ? 'link' : 'script');
        element.onload = function () {
          resolve();
        };
        element.onerror = function () {
          delete loads[address];
          element.remove();
          reject(new Error('The file ' + address + ' did not load.'));
        };
        if (isStyle) {
          element.rel = 'stylesheet';
          element.href = address;
        } else {
          // The scripts of a page run in their order.
          element.async = false;
          element.src = address;
        }
        document.head.appendChild(element);
      });
    if (!isStyle) {
      // The scripts of the site have the same list. A sign-in waits for the public data.
      (window.__TDC__.loads = window.__TDC__.loads || []).push(loads[address].catch(ignore));
    }
    return loads[address];
  };

  /**
   * @summary Asks for the file of a page.
   * @param {string} path The path of the page.
   * @returns {Promise<object | null>} The record, or `null` when the site does not have the page.
   */
  app.record = function (path) {
    return fetch(app.files + path + '.json').then(function (response) {
      // A server with a rule for the addresses of the app can send index.html for a missing file.
      var type = response.headers.get('content-type') || '';
      return response.ok && type.indexOf('json') >= 0 ? response.json() : null;
    });
  };

  /** The page of the address, before any redirect. */
  var route = app.routeOf(location.href);

  /** The version folder of the page. The root and `latest/` lead to the newest version. */
  var folder = route ? decodeURIComponent(route.path.split('/')[0]) : '';
  if (!Object.prototype.hasOwnProperty.call(app.builds, folder)) {
    folder = app.latest;
  }

  /** The scripts and the styles of the version. */
  var assets = app.files + encodeURIComponent(folder) + '/assets/';

  /** The end of the address of each file that changes with the build. */
  var stamp = '?v=' + app.builds[folder];

  /** The import map of the modules of the version. */
  var map = document.createElement('script');
  map.type = 'importmap';
  map.setAttribute('data-tsdocurator', '');
  map.textContent = JSON.stringify({
    imports: Object.fromEntries(
      Object.keys(app.modules)
        .map(function (name) {
          return [name, assets + app.modules[name]];
        })
        .concat(
          // The scripts import each other with no hash in the address, so the map adds it.
          app.scripts.map(function (name) {
            return [assets + name, assets + name + stamp];
          }),
        ),
    ),
  });
  document.head.appendChild(map);

  /**
   * @summary Does nothing: the client asks for the file again, and handles the problem.
   * @returns {void}
   */
  function ignore() {}

  app.load(assets + 'css/site.css' + stamp, true).catch(ignore);
  app.load(assets + 'js/theme.js' + stamp).catch(ignore);
  app.load(assets + 'js/base.js' + stamp).catch(ignore);
  if (route) {
    app.first = { path: route.path, record: app.record(route.path) };
    app.first.record.catch(ignore);
  }
})();
