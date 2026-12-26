/**
 * @fileoverview
 * @summary Runs a compiled example in a sandboxed frame, and sends its output to the page.
 * @description
 * The page makes the frame with `sandbox="allow-scripts"` and no `allow-same-origin`, so the
 * frame has an origin of its own that nothing else has. The program cannot read the storage,
 * the cookies or the document of the page (R-22). It also has no storage of its own: the
 * browser refuses `localStorage`, IndexedDB and the file system to such an origin.
 *
 * ```text
 *   page                                   frame
 *        <-- { altjsdoc: 'ready' }
 *        --> { altjsdoc: 'start', code }   import(blob of the code)
 *        <-- { altjsdoc: 'output', stream, text }
 *        <-- { altjsdoc: 'size', height }  the program put something in the document
 *        <-- { altjsdoc: 'refused' }       the program used storage or the address, which a sandbox does not have
 *        <-- { altjsdoc: 'end', ok, durationMs }
 * ```
 *
 * The program can send these messages too. It can only change its own output with them.
 * @author MathAid
 */

(function () {
  'use strict';

  /** The page around the frame. */
  var page = window.parent;

  /** The formatter, before the program can change it. */
  var formatLog = window.__AJD__.formatLog;

  /** The spaces that `console.group` adds to each line. */
  var indent = '';

  /**
   * @summary Sends a message to the page.
   * @param {object} message The message.
   * @returns {void}
   */
  function send(message) {
    // The frame does not know the origin of the page, and the output is not a secret.
    page.postMessage(message, '*');
  }

  /**
   * @summary Sends one line of output.
   * @param {'stdout' | 'stderr'} stream The stream.
   * @param {string} text The text.
   * @returns {void}
   */
  function write(stream, text) {
    send({
      altjsdoc: 'output',
      stream: stream,
      text: indent + text.replace(/\n/g, '\n' + indent) + '\n',
    });
  }

  /**
   * @summary Writes an error that the program did not catch.
   * @param {unknown} error The error.
   * @returns {void}
   */
  function fail(error) {
    write('stderr', 'Uncaught ' + formatLog([error]));
  }

  [
    ['log', 'stdout'],
    ['info', 'stdout'],
    ['debug', 'stdout'],
    ['table', 'stdout'],
    ['warn', 'stderr'],
    ['error', 'stderr'],
    ['trace', 'stderr'],
  ].forEach(function (entry) {
    var native = console[entry[0]];
    console[entry[0]] = function () {
      write(entry[1], formatLog(arguments));
      // The developer tools keep the live objects.
      native.apply(console, arguments);
    };
  });
  console.dir = function (value) {
    write('stdout', formatLog([value]));
  };
  console.assert = function (condition) {
    if (!condition) {
      var rest = Array.prototype.slice.call(arguments, 1);
      write('stderr', 'Assertion failed' + (rest.length > 0 ? ': ' + formatLog(rest) : ''));
    }
  };
  console.group = console.groupCollapsed = function () {
    if (arguments.length > 0) {
      write('stdout', formatLog(arguments));
    }
    indent += '  ';
  };
  console.groupEnd = function () {
    indent = indent.slice(2);
  };

  /** Whether the page knows that the program used something that the sandbox does not have. */
  var told = false;

  /**
   * @summary Tells the page when the program uses a function that a sandbox refuses. The browser still refuses it.
   * @description A program can catch the error, or wait forever, so the output does not always say why it is wrong.
   * @param {object | undefined} owner The object that has the function or the accessor.
   * @param {string} name The name.
   * @returns {void}
   */
  function watch(owner, name) {
    var property = owner && Object.getOwnPropertyDescriptor(owner, name);
    if (!property || !property.configurable) {
      return;
    }
    var kind = property.get ? 'get' : 'value';
    var native = property[kind];
    if (typeof native !== 'function') {
      return;
    }
    property[kind] = function () {
      if (!told) {
        told = true;
        send({ altjsdoc: 'refused' });
      }
      return native.apply(this, arguments);
    };
    Object.defineProperty(owner, name, property);
  }

  // A page that is not on https has only some of these.
  watch(window, 'localStorage');
  watch(window, 'sessionStorage');
  watch(window, 'caches');
  watch(Document.prototype, 'cookie');
  watch(window.IDBFactory && window.IDBFactory.prototype, 'open');
  watch(window.IDBFactory && window.IDBFactory.prototype, 'databases');
  watch(window.LockManager && window.LockManager.prototype, 'request');
  watch(window.StorageManager && window.StorageManager.prototype, 'getDirectory');
  watch(History.prototype, 'pushState');
  watch(History.prototype, 'replaceState');

  window.addEventListener('error', function (event) {
    fail(event.error || event.message);
  });
  window.addEventListener('unhandledrejection', function (event) {
    fail(event.reason);
  });

  window.addEventListener('message', function start(event) {
    if (event.source !== page || !event.data || event.data.altjsdoc !== 'start') {
      return;
    }
    window.removeEventListener('message', start);
    new ResizeObserver(function () {
      send({
        altjsdoc: 'size',
        height: document.body.childNodes.length === 0 ? 0 : document.documentElement.scrollHeight,
      });
    }).observe(document.body);
    var url = URL.createObjectURL(new Blob([event.data.code], { type: 'text/javascript' }));
    var began = performance.now();
    var end = function (ok) {
      send({ altjsdoc: 'end', ok: ok, durationMs: performance.now() - began });
    };
    import(url).then(
      function () {
        end(true);
      },
      function (error) {
        fail(error);
        end(false);
      },
    );
  });
  send({ altjsdoc: 'ready' });
})();
