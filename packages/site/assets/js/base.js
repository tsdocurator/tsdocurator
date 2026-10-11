/**
 * @fileoverview
 * @summary The base script of every page: the banners and the sidebar tree.
 * @description
 * The script is a classic script, not a module, so it runs from `file://` too. The theme
 * script (`theme.js`, from `@altjsdoc/theme`) runs before it and sets the theme before the
 * first paint. This script does these steps when the page is ready:
 *
 * 1. When the page comes from `file://`, show the limited-mode banner with a link to the local-server guide.
 * 2. Make the close button of the icon notice work. Over HTTP, read `assets/icons/map.json`
 *    and hide the notice when no icon comes from `@jetbrains/icons` any more (P-029).
 * 3. Make the module tree of the sidebar from the data in `window.__AJD__.nav`.
 *
 * Every page works with no script. The script only adds to the page.
 * @author MathAid
 */

(function () {
  'use strict';

  /** The root element of the page. */
  var root = document.documentElement;

  /** The URL of the output folder, relative to the page. */
  var base = root.getAttribute('data-root') || './';

  /**
   * @summary Reads a saved value, or returns `null` when storage is not available.
   * @param {string} key The key.
   * @returns {string | null} The value.
   */
  function load(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /**
   * @summary Saves a value, and does nothing when storage is not available.
   * @param {string} key The key.
   * @param {string} value The value.
   * @returns {void}
   */
  function save(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Storage is blocked, for example in a private window. The page works without it.
    }
  }

  /**
   * @summary Shows the limited-mode banner when the page comes from disk.
   * @returns {void}
   */
  function showFileBanner() {
    if (location.protocol !== 'file:' || load('ajd:notice:file') === 'closed') {
      return;
    }
    var banner = document.createElement('div');
    banner.className = 'ajd-banner ajd-file-notice';
    banner.setAttribute('role', 'note');
    var text = document.createElement('p');
    text.appendChild(
      document.createTextNode('You opened these pages from a folder, so some features are off. '),
    );
    var link = document.createElement('a');
    link.href = root.getAttribute('data-guide') || '#';
    link.textContent = 'Use a local server for all features.';
    text.appendChild(link);
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.addEventListener('click', function () {
      save('ajd:notice:file', 'closed');
      banner.remove();
    });
    banner.appendChild(text);
    banner.appendChild(close);
    var skip = document.querySelector('.ajd-skip');
    document.body.insertBefore(banner, skip ? skip.nextSibling : document.body.firstChild);
  }

  /**
   * @summary Makes the icon notice closable, and hides it when the site no longer uses the default icons.
   * @returns {void}
   */
  function setUpIconNotice() {
    var notice = document.querySelector('.ajd-icons-notice');
    if (!notice) {
      return;
    }
    var close = notice.querySelector('[data-notice="icons"]');
    if (close) {
      close.hidden = false;
      close.addEventListener('click', function () {
        save('ajd:notice:icons', 'closed');
        root.setAttribute('data-icons-notice', 'closed');
      });
    }
    // The map is the record of the icons. A reader of the site can swap icons in it with no
    // rebuild, so check it again. Browsers block fetch from disk, so this runs only over HTTP.
    if (location.protocol === 'file:' || typeof fetch !== 'function') {
      return;
    }
    fetch(base + 'assets/icons/map.json')
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (map) {
        if (!map) {
          return;
        }
        var stillDefault = Object.keys(map).some(function (name) {
          return map[name] && map[name].source === '@jetbrains/icons';
        });
        if (!stillDefault) {
          notice.remove();
        }
      })
      .catch(function () {
        // Keep the notice when the map cannot be read.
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
    nodes.forEach(function (node) {
      var item = document.createElement('li');
      var label;
      if (node.path) {
        label = document.createElement('a');
        label.href = base + node.path;
        if (label.href === here) {
          label.setAttribute('aria-current', 'page');
        }
      } else {
        label = document.createElement('span');
      }
      label.textContent = node.label;
      if (node.children && node.children.length > 0) {
        var details = document.createElement('details');
        var summary = document.createElement('summary');
        summary.appendChild(label);
        details.appendChild(summary);
        var children = treeList(node.children, here);
        details.appendChild(children);
        details.open =
          children.querySelector('[aria-current="page"]') !== null ||
          label.getAttribute('aria-current') === 'page';
        item.appendChild(details);
      } else {
        item.appendChild(label);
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
    var tree = document.getElementById('ajd-tree');
    var data = window.__AJD__ && window.__AJD__.nav;
    if (!tree || !data) {
      return;
    }
    var nodes = data[tree.getAttribute('data-project') || ''];
    if (!nodes) {
      return;
    }
    var title = document.createElement('h2');
    title.textContent = 'Modules';
    tree.appendChild(title);
    tree.appendChild(treeList(nodes, location.href.split('#')[0]));
    tree.hidden = false;
  }

  document.addEventListener('DOMContentLoaded', function () {
    showFileBanner();
    setUpIconNotice();
    showTree();
  });
})();
