/**
 * @fileoverview
 * @summary The base script of every page: the theme before paint, the limited-mode banner and the sidebar tree.
 * @description
 * The script is a classic script, not a module, so it runs from `file://` too. The head
 * of each page loads it with no `defer`, so it sets the theme before the first paint. It
 * does these steps:
 *
 * 1. Read the saved theme and set `data-theme` on the root element.
 * 2. When the page comes from `file://`, show a banner that links to the local-server guide.
 * 3. Make the module tree of the sidebar from the data in `window.__AJD__.nav`.
 *
 * Every page works with no script. The script only adds to the page.
 * @author MathAid
 */

(function () {
  'use strict';

  /** The root element of the page. */
  var root = document.documentElement;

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

  /** The saved theme: `light`, `dark`, `hc-light` or `hc-dark`. */
  var theme = load('ajd-theme');
  if (theme === 'light' || theme === 'dark' || theme === 'hc-light' || theme === 'hc-dark') {
    root.setAttribute('data-theme', theme);
  }

  /**
   * @summary Shows the limited-mode banner when the page comes from disk.
   * @returns {void}
   */
  function showBanner() {
    if (location.protocol !== 'file:' || load('ajd-banner-file') === 'closed') {
      return;
    }
    var banner = document.createElement('div');
    banner.className = 'ajd-banner';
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
    close.className = 'ajd-banner-close';
    close.textContent = 'Close';
    close.addEventListener('click', function () {
      save('ajd-banner-file', 'closed');
      banner.remove();
    });
    banner.appendChild(text);
    banner.appendChild(close);
    document.body.insertBefore(banner, document.body.firstChild);
  }

  /**
   * @summary Makes a list of tree nodes.
   * @param {Array<{label: string, path?: string, children?: Array<object>}>} nodes The nodes.
   * @param {string} base The URL of the output folder, relative to the page.
   * @param {string} here The URL of the page, to mark the current node.
   * @returns {HTMLUListElement} The list.
   */
  function treeList(nodes, base, here) {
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
        var children = treeList(node.children, base, here);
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
   * @summary Fills the sidebar tree from the data of the current project.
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
    var here = location.href.split('#')[0];
    tree.appendChild(treeList(nodes, root.getAttribute('data-root') || './', here));
    tree.hidden = false;
    // The tree has the entry points too, so the static list is not necessary now.
    var entries = document.querySelector('.ajd-entries');
    if (entries) {
      entries.hidden = true;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    showBanner();
    showTree();
  });
})();
