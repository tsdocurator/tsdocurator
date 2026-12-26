/**
 * @fileoverview
 * @summary Runs a compiled example in a sandboxed frame, and sends its output to the page.
 * @description
 * The program can never read the storage, the cookies or the document of the page (R-22). The
 * frame has one of two origins:
 *
 * ```text
 *   opaque     sandbox="allow-scripts"                     an origin that nothing else has, and
 *              a document of the page (srcdoc)             no storage: the browser refuses it
 *
 *   separate   sandbox="allow-scripts allow-same-origin"   the origin of the sandbox page, with
 *              the sandbox page (`sandboxPage`)            storage that is empty at each start
 * ```
 *
 * The messages are the same for both:
 *
 * ```text
 *   page                                   frame
 *        <-- { tsdocurator: 'ready' }
 *        --> { tsdocurator: 'start', code }   import(blob of the code)
 *        <-- { tsdocurator: 'blocked', reason }  the frame does not run the program (`origin`, `storage`)
 *        <-- { tsdocurator: 'output', stream, text }
 *        <-- { tsdocurator: 'size', height }  the program put something in the document
 *        <-- { tsdocurator: 'refused' }       the program used storage or the address, which this frame does not have
 *        <-- { tsdocurator: 'end', ok, durationMs }
 * ```
 *
 * The program can send these messages too. It can only change its own output with them.
 * @author MathAid
 */

(function () {
  'use strict';

  /** The page around the frame. */
  var page = window.parent;

  /** Whether the browser gave the frame an origin that nothing else has. */
  var opaque = window.origin === 'null';

  /** The only origin that a sandbox page works on. The document of an opaque frame names none. */
  var home = document.documentElement.getAttribute('data-origin');

  if (page === window) {
    // The owner of the site opens the address to see that the page is there.
    document.addEventListener('DOMContentLoaded', function () {
      document.body.textContent =
        window.origin === home
          ? 'This page runs the examples of a documentation site.'
          : 'This page runs examples only at ' + home + '.';
    });
    return;
  }

  /** The style of the document. A document with nothing in it has no height. */
  var style = document.createElement('style');
  style.textContent = 'body{margin:0;padding:12px;font:16px/1.5 system-ui}body:empty{padding:0}';
  document.head.append(style);

  /** The formatter, before the program can change it. */
  var formatLog = window.__TDC__.formatLog;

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
      tsdocurator: 'output',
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
        send({ tsdocurator: 'refused' });
      }
      return native.apply(this, arguments);
    };
    Object.defineProperty(owner, name, property);
  }

  /**
   * @summary Returns whether the frame has storage. An opaque origin has none, and a reader can turn it off for the frames of other sites.
   * @returns {boolean} `true` when it has storage.
   */
  function hasStorage() {
    try {
      return Boolean(window.localStorage);
    } catch {
      return false;
    }
  }

  /** Whether the program can use storage. */
  var storage = hasStorage();

  /** The time to clear the storage, in milliseconds. Another tab can keep a database open. */
  var CLEAR_MS = 3000;

  /**
   * @summary Deletes a database.
   * @param {string} name The name.
   * @returns {Promise<void>} Settles when it is gone. It waits while a page has it open.
   */
  function deleteDatabase(name) {
    return new Promise(function (resolve, reject) {
      var request = window.indexedDB.deleteDatabase(name);
      request.onsuccess = function () {
        resolve();
      };
      request.onerror = function () {
        reject(request.error);
      };
    });
  }

  /**
   * @summary Returns what a store has.
   * @param {() => Promise<unknown[]>} read Reads the store.
   * @returns {Promise<unknown[]>} The parts. None when the browser does not have the store or refuses it, as a private window can: the program cannot use it either.
   */
  function partsOf(read) {
    return Promise.resolve()
      .then(read)
      .catch(function () {
        return [];
      });
  }

  /**
   * @summary Returns the files and the folders of the origin.
   * @returns {Promise<{ folder: FileSystemDirectoryHandle, name: string }[]>} Each one, with the folder that has it.
   */
  async function readFiles() {
    var folder = await navigator.storage.getDirectory();
    var files = [];
    for await (var name of folder.keys()) {
      files.push({ folder: folder, name: name });
    }
    return files;
  }

  /**
   * @summary Empties the storage of the origin, so an example prints the same text each time.
   * @description The origin of a sandbox page has nothing else on it.
   * @returns {Promise<unknown>} Settles when it is empty. It rejects when another page holds a part of it.
   */
  function clearStorage() {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.cookie.split(';').forEach(function (cookie) {
      // A browser removes a cookie only for the attributes that it was set with.
      ['', '; SameSite=None; Secure', '; SameSite=None; Secure; Partitioned'].forEach(
        function (attributes) {
          document.cookie = cookie.split('=')[0].trim() + '=; Max-Age=0; Path=/' + attributes;
        },
      );
    });
    var late = new Promise(function (resolve, reject) {
      setTimeout(reject, CLEAR_MS, new Error('Another page uses the storage.'));
    });
    var work = Promise.all(
      [
        [
          function () {
            return window.indexedDB.databases();
          },
          function (database) {
            return deleteDatabase(database.name);
          },
        ],
        [
          function () {
            return window.caches.keys();
          },
          function (name) {
            return window.caches.delete(name);
          },
        ],
        [
          readFiles,
          function (file) {
            return file.folder.removeEntry(file.name, { recursive: true });
          },
        ],
        [
          function () {
            return navigator.serviceWorker.getRegistrations();
          },
          function (registration) {
            return registration.unregister();
          },
        ],
      ].map(function (store) {
        return partsOf(store[0]).then(function (parts) {
          return Promise.all(
            parts.map(function (part) {
              return store[1](part);
            }),
          );
        });
      }),
    );
    return Promise.race([work, late]);
  }

  if (!storage) {
    // A page that is not on https has only some of these.
    watch(window, 'localStorage');
    watch(window, 'sessionStorage');
    watch(window, 'caches');
    watch(Document.prototype, 'cookie');
    watch(window.IDBFactory && window.IDBFactory.prototype, 'open');
    watch(window.IDBFactory && window.IDBFactory.prototype, 'databases');
    watch(window.LockManager && window.LockManager.prototype, 'request');
    watch(window.StorageManager && window.StorageManager.prototype, 'getDirectory');
  }
  if (opaque) {
    watch(History.prototype, 'pushState');
    watch(History.prototype, 'replaceState');
  }

  window.addEventListener('error', function (event) {
    fail(event.error || event.message);
  });
  window.addEventListener('unhandledrejection', function (event) {
    fail(event.reason);
  });

  /**
   * @summary Runs the program.
   * @param {string} code The code of the module.
   * @returns {void}
   */
  function run(code) {
    new ResizeObserver(function () {
      send({
        tsdocurator: 'size',
        height: document.body.childNodes.length === 0 ? 0 : document.documentElement.scrollHeight,
      });
    }).observe(document.body);
    var url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    var began = performance.now();
    var end = function (ok) {
      send({ tsdocurator: 'end', ok: ok, durationMs: performance.now() - began });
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
  }

  window.addEventListener('message', function start(event) {
    if (event.source !== page || !event.data || event.data.tsdocurator !== 'start') {
      return;
    }
    window.removeEventListener('message', start);
    var code = event.data.code;
    if (opaque) {
      run(code);
      return;
    }
    // On the origin of the docs, a program could read the storage of the docs (R-22). The page
    // checks this too, but another site can also show this document in a frame.
    if (window.origin !== home || event.origin === window.origin) {
      send({ tsdocurator: 'blocked', reason: 'origin' });
      return;
    }
    (storage ? clearStorage() : Promise.resolve()).then(
      function () {
        // A program that reads its address sees the same one on every server.
        history.replaceState(null, '', '/');
        run(code);
      },
      function () {
        send({ tsdocurator: 'blocked', reason: 'storage' });
      },
    );
  });
  send({ tsdocurator: 'ready' });
})();
