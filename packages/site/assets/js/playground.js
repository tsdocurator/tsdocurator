/**
 * @fileoverview
 * @summary The playground: it adds Run and Edit to the examples of a page, when the site has a runner server.
 * @description
 * The build marks the examples that can run. With no server in the config, a page has no mark
 * and never loads this file, so its examples are source code only (P-009).
 *
 * ```text
 *   <section class="tdc-example-file" data-runner="wss://..." data-environment="...">
 *     <details class="tdc-example-item" data-play="node web">
 *       <figure data-file="main.ts">     Edit puts a text field in its place
 *       bar      runtimes, Run or Stop, Edit or Reset, and the status
 *       output   what the program writes
 *       frame    the page of a web program, in a sandbox
 * ```
 *
 * The page connects to the server only when the reader selects Run. A reader who only reads
 * sends nothing.
 *
 * A server runtime sends its output back. For `web`, the server sends the compiled module, and
 * the page runs it in a frame (see `playground-frame.js`). The origin of the frame is never the
 * origin of the page:
 *
 * ```text
 *   no data-sandbox               an opaque origin, with no storage
 *   data-sandbox="https://..."    the origin of the sandbox page, with storage of its own
 *                                 on the origin of the page: nothing runs
 * ```
 * @author MathAid
 */

import { createRunnerClient } from './runner-client.js';

/** The most output of a program in a frame, in characters. A server has its own limit. */
const OUTPUT_LIMIT = 256 * 1024;

/** The tallest frame, in CSS pixels. A taller document scrolls in it. */
const FRAME_LIMIT = 480;

/** The time to connect while the browser asks the reader for permission, in milliseconds. */
const PERMISSION_MS = 120_000;

/**
 * The time that each try to load a sandbox page has, in milliseconds. After an endless loop,
 * Chrome puts the next frame in the process where the loop still runs. The process ends with
 * that frame, so another try works.
 */
const SANDBOX_TRIES = [2000, 4000, 9000];

/** The host names of this computer. */
const LOOPBACK = /^(?:localhost|.+\.localhost|127(?:\.\d{1,3}){3}|\[::1\])$/;

/** The host names of a local network. */
const PRIVATE =
  /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|\[f(?:[cd]|e80)).*|.+\.local$/;

/** The error codes of the protocol that have a text for the reader. */
const ERRORS = {
  '-32001': 'playground.unauthorized',
  '-32004': 'playground.busy',
  '-32005': 'playground.noRuntime',
  '-32007': 'playground.installFailed',
  '-32008': 'playground.compileFailed',
  '-32009': 'playground.tooLarge',
  '-32800': 'playground.stopped',
};

/** The text for each reason of a sandbox that does not run a program. */
const SANDBOX_ERRORS = {
  origin: 'playground.sandboxOrigin',
  unreachable: 'playground.sandboxUnreachable',
  storage: 'playground.sandboxBusy',
};

/**
 * @summary Returns what the browser thinks about a request from this page to the runner.
 * @description
 * A page of a public site needs the permission of the reader for a server on their computer or
 * their network. The browser asks at the first connection. A page that is on this computer
 * itself needs none.
 * @param {string} address The address of the runner.
 * @returns {Promise<'granted' | 'prompt' | 'denied'>} The state. A browser that does not have the permission gives `granted`.
 */
async function networkPermission(address) {
  const host = new URL(address).hostname;
  const name = LOOPBACK.test(host)
    ? 'loopback-network'
    : PRIVATE.test(host)
      ? 'local-network'
      : undefined;
  if (name === undefined || LOOPBACK.test(location.hostname)) {
    return 'granted';
  }
  try {
    return (await navigator.permissions.query({ name })).state;
  } catch {
    return 'granted';
  }
}

/**
 * @summary Makes an element.
 * @param {string} tag The name of the tag.
 * @param {Record<string, string>} [attributes] The attributes.
 * @param {...(Node | string)} children The children.
 * @returns {HTMLElement} The element.
 */
function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

/**
 * @summary Makes a button with an icon.
 * @param {string} name The name of the icon, and the end of the class.
 * @param {string} label The text.
 * @returns {HTMLButtonElement} The button.
 */
function button(name, label) {
  return element(
    'button',
    { type: 'button', class: `tdc-play-button tdc-play-${name}` },
    element('span', { class: `tdc-icon tdc-icon-small tdc-i-${name}`, 'aria-hidden': 'true' }),
    element('span', {}, label),
  );
}

/**
 * @summary Returns whether an address is on the origin of this page.
 * @param {string} address The address.
 * @returns {boolean} `true` for the same scheme, host and port.
 */
function isOwnOrigin(address) {
  // A page with an opaque origin has the text "null", which is never the origin of an address.
  return new URL(address).origin === window.origin;
}

/**
 * @summary Runs a module in a sandboxed frame.
 * @param {HTMLElement} place The element that gets the frame.
 * @param {string} code The code of the module.
 * @param {string} title The accessible name of the frame.
 * @param {{ address: string, tries: number[] } | undefined} sandbox The sandbox page and the time of each try to load it, or `undefined` for a frame with an opaque origin.
 * @param {{ onOutput: Function, onRefused: Function, onBlocked: Function, onEnd: Function }} handlers What gets the output, the first use of something that the frame does not have, the reason why the program did not start, and the end.
 * @returns {() => void} Stops the program: it removes the frame.
 */
function runInFrame(place, code, title, sandbox, handlers) {
  /** The origin of the sandbox page. An opaque origin has no name. */
  const origin = sandbox && new URL(sandbox.address).origin;
  // allow-same-origin is safe only on another origin: on the origin of the page, the program
  // could read the storage of the page (R-22).
  if (sandbox && isOwnOrigin(sandbox.address)) {
    throw new Error('The sandbox has the origin of the page.');
  }
  let frame;
  let timer;
  let size = 0;
  let started = false;
  const show = (tries) => {
    frame = element('iframe', { class: 'tdc-play-frame', sandbox: 'allow-scripts', title });
    if (sandbox) {
      frame.sandbox.add('allow-same-origin');
      frame.src = sandbox.address;
      timer = setTimeout(() => {
        if (tries.length > 1) {
          frame.remove();
          show(tries.slice(1));
        } else {
          stop();
          handlers.onBlocked('unreachable');
        }
      }, tries[0]);
    } else {
      const script = (name) =>
        `<script src="${new URL(name + new URL(import.meta.url).search, import.meta.url).href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></script>`;
      frame.srcdoc = `<!doctype html><meta charset="utf-8">${script('console-format.js')}${script('playground-frame.js')}<body></body>`;
    }
    frame.style.blockSize = '0';
    place.append(frame);
  };
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener('message', receive);
    frame.remove();
  };
  function receive(event) {
    // Every opaque frame has the origin "null", so only the source tells them apart.
    if (
      event.source !== frame.contentWindow ||
      !event.data ||
      (sandbox && event.origin !== origin)
    ) {
      return;
    }
    const { data } = event;
    if (data.tsdocurator === 'ready') {
      if (started) {
        // The program loaded its page again. One click is one run.
        stop();
        handlers.onEnd({ reason: 'stopped' });
        return;
      }
      started = true;
      clearTimeout(timer);
      frame.contentWindow.postMessage({ tsdocurator: 'start', code }, sandbox ? origin : '*');
    } else if (data.tsdocurator === 'blocked') {
      stop();
      handlers.onBlocked(Object.hasOwn(SANDBOX_ERRORS, data.reason) ? data.reason : 'origin');
    } else if (data.tsdocurator === 'output') {
      const text = String(data.text);
      size += text.length;
      if (size > OUTPUT_LIMIT) {
        stop();
        handlers.onEnd({ reason: 'output-limit' });
      } else {
        handlers.onOutput(data.stream === 'stderr' ? 'stderr' : 'stdout', text);
      }
    } else if (data.tsdocurator === 'size') {
      frame.style.blockSize = `${Math.min(FRAME_LIMIT, Math.max(0, Number(data.height) || 0))}px`;
    } else if (data.tsdocurator === 'refused') {
      handlers.onRefused();
    } else if (data.tsdocurator === 'end') {
      handlers.onEnd({
        reason: 'exit',
        code: data.ok ? 0 : 1,
        durationMs: Number(data.durationMs),
      });
    }
  }
  window.addEventListener('message', receive);
  show(sandbox?.tries);
  return stop;
}

/**
 * @summary Adds the controls to one example.
 * @param {HTMLElement} item The accordion of the example.
 * @param {object} options What the examples of the page share.
 * @param {(key: string, params?: object) => string} options.message Returns a UI message.
 * @param {(pre: HTMLElement) => void} options.addCopy Gives a block of code a button that copies it.
 * @param {(address: string) => object} options.clientFor Returns the client of a server.
 * @param {{ clear: () => void }} options.sandboxes Removes the frame of the program that has the storage of the sandbox page.
 * @param {number} options.index The number of the example, for the names of the inputs.
 * @returns {void}
 */
function addPlayground(item, { message, addCopy, clientFor, sandboxes, index }) {
  const file = item.closest('[data-runner]');
  const address = file.getAttribute('data-runner');
  const sandbox = file.getAttribute('data-sandbox');
  const environment = file.getAttribute('data-environment');
  const client = clientFor(address);
  const sources = Array.from(item.querySelectorAll('[data-file]'), (figure) => {
    const code = figure.querySelector('pre');
    return { name: figure.getAttribute('data-file'), code, text: code.textContent, field: null };
  });

  const inputs = item
    .getAttribute('data-play')
    .split(' ')
    .map((id, position) => {
      const input = element('input', { type: 'radio', name: `tdc-play-${index}`, value: id });
      input.checked = position === 0;
      return input;
    });
  const runtimes = element(
    'div',
    {
      class: 'tdc-choices tdc-play-runtimes',
      role: 'radiogroup',
      'aria-label': message('playground.runtime'),
    },
    ...inputs.map((input) => element('label', {}, input, element('span', {}, input.value))),
  );
  const run = button('run', message('playground.run'));
  run.setAttribute('aria-keyshortcuts', 'Control+Enter');
  const stop = button('stop', message('playground.stop'));
  const edit = button('edit', message('playground.edit'));
  const reset = button('reset', message('playground.reset'));
  const status = element('span', { class: 'tdc-play-status', role: 'status' });
  const code = element('code');
  const output = element(
    'figure',
    { class: 'tdc-example-block tdc-play-output' },
    element('figcaption', {}, message('playground.output')),
    element('pre', { class: 'tdc-code', tabindex: '0' }, code),
  );
  const play = element(
    'div',
    { class: 'tdc-play', lang: document.documentElement.lang, dir: document.documentElement.dir },
    element('div', { class: 'tdc-play-bar' }, runtimes, run, stop, edit, reset, status),
    output,
  );
  addCopy(output.querySelector('pre'));
  stop.hidden = true;
  reset.hidden = true;
  output.hidden = true;
  sources.at(-1).code.closest('[data-file]').after(play);

  /** Stops the run that is on now. A run that is not the last one changes nothing. */
  let current = { stop: () => {} };

  /** What the status says about the sandbox: the reason of a wrong output. */
  let note = '';

  /** Shows a status, with the note after it. */
  const setStatus = (text) => {
    status.textContent = [text, note].filter(Boolean).join(' ');
  };

  /** Shows whether a program runs. The focus stays on the button that took its place. */
  const showRunning = (running) => {
    const [show, hide] = running ? [stop, run] : [run, stop];
    const focused = document.activeElement === hide;
    show.hidden = false;
    hide.hidden = true;
    if (focused) {
      show.focus();
    }
  };

  const write = (stream, text) => {
    code.append(stream === 'stderr' ? element('span', { class: 'tdc-play-stderr' }, text) : text);
  };

  /** Shows the end of a run. */
  const showEnd = (runtime, exit) => {
    showRunning(false);
    const params = { runtime, ms: Math.round(exit.durationMs || 0), code: exit.code };
    if (exit.reason === 'exit') {
      setStatus(message(exit.code ? 'playground.exitCode' : 'playground.done', params));
      if (code.textContent === '') {
        code.textContent = message('playground.noOutput');
      }
    } else if (exit.reason === 'stopped') {
      setStatus(message('playground.stopped'));
    } else if (exit.reason === 'timeout') {
      setStatus(message('playground.timeout', { seconds: params.ms / 1000 }));
    } else if (exit.reason === 'output-limit') {
      setStatus(message('playground.outputLimit'));
    } else {
      setStatus(message('playground.refused', { message: exit.message || '' }));
    }
  };

  /** Shows why a run did not start, or why it lost its server. */
  const showProblem = async (error) => {
    showRunning(false);
    output.hidden = code.textContent === '';
    if (error.kind === 'unreachable') {
      const blocked = (await networkPermission(address)) === 'denied';
      setStatus(
        message(blocked ? 'playground.blocked' : 'playground.unreachable', {
          address: new URL(address).host,
        }),
      );
    } else if (error.kind === 'sandbox') {
      setStatus(message(SANDBOX_ERRORS[error.reason], { address: new URL(sandbox).host }));
    } else if (error.kind === 'lost') {
      setStatus(message('playground.lost'));
    } else {
      const key = ERRORS[String(error.code)] || 'playground.refused';
      setStatus(message(key, { message: error.message }));
      for (const problem of error.data?.diagnostics || []) {
        const where = [problem.file, problem.line, problem.column].filter(Boolean).join(':');
        write('stderr', `${where === '' ? '' : `${where} `}${problem.message}\n`);
      }
      output.hidden = code.textContent === '';
    }
  };

  /** Turns off the runtimes that the server does not have, and returns the one to use. */
  const pickRuntime = (info) => {
    const ids = new Set(info.runtimes.map((each) => each.id));
    for (const input of inputs) {
      input.disabled = !ids.has(input.value);
      input.closest('label').title = input.disabled ? message('playground.noRuntime') : '';
    }
    const chosen =
      inputs.find((input) => input.checked && !input.disabled) ||
      inputs.find((input) => !input.disabled);
    if (chosen === undefined) {
      return undefined;
    }
    chosen.checked = true;
    return info.runtimes.find((each) => each.id === chosen.value);
  };

  const start = async () => {
    current.stop();
    const controller = new AbortController();
    /** The run of this click. */
    const mine = { stop: () => controller.abort() };
    current = mine;
    /** Calls a function only while this run is the last one. */
    const ifCurrent =
      (action) =>
      (...args) => {
        if (current === mine) {
          action(...args);
        }
      };
    code.textContent = '';
    note = '';
    showRunning(true);
    try {
      const permission = await networkPermission(address);
      ifCurrent(() => {
        setStatus(
          message(permission === 'prompt' ? 'playground.permission' : 'playground.connecting'),
        );
      })();
      const info = await client.connect(permission === 'prompt' ? PERMISSION_MS : undefined);
      if (controller.signal.aborted) {
        return;
      }
      const runtime = pickRuntime(info);
      if (runtime === undefined) {
        setStatus(message('playground.noRuntime'));
        showRunning(false);
        return;
      }
      if (runtime.kind === 'web' && sandbox && isOwnOrigin(sandbox)) {
        await showProblem({ kind: 'sandbox', reason: 'origin' });
        return;
      }
      const label =
        runtime.kind === 'web' ? runtime.id : `${runtime.id} ${/^\d*/.exec(runtime.version)[0]}`;
      if (environment) {
        const hash = file.getAttribute('data-environment-hash');
        await client.prepare(
          hash,
          async () => {
            // With a site that is all protected, the manifest is on the content server.
            const source = window.__TDC__?.source;
            return (await fetch(source ? await source(environment) : environment)).text();
          },
          ifCurrent(() => {
            setStatus(message('playground.preparing'));
          }),
        );
      }
      if (controller.signal.aborted) {
        return;
      }
      setStatus(message('playground.running'));
      const handlers = {
        signal: controller.signal,
        onOutput: ifCurrent((stream, text) => {
          output.hidden = false;
          write(stream, text);
        }),
        onExit: ifCurrent((exit) => {
          output.hidden = false;
          showEnd(label, exit);
        }),
        onLost: ifCurrent((error) => void showProblem(error)),
      };
      const started = await client.start(
        {
          runtime: runtime.id,
          files: sources.map(({ name, text, field }) => ({
            name,
            code: field === null ? text : field.value,
          })),
          entry: sources[0].name,
          ...(environment ? { environment: file.getAttribute('data-environment-hash') } : {}),
        },
        handlers,
      );
      if (controller.signal.aborted) {
        started.stop();
        return;
      }
      if (started.module === undefined) {
        mine.stop = started.stop;
      } else {
        const isPrompt = sandbox && (await networkPermission(sandbox)) === 'prompt';
        if (controller.signal.aborted) {
          return;
        }
        let ended = false;
        // The programs of one sandbox page share its storage, so only one of them can be there.
        sandboxes.clear();
        const remove = runInFrame(
          play,
          started.module.code,
          message('playground.frame'),
          sandbox
            ? // A new frame would close the question of the browser.
              { address: sandbox, tries: isPrompt ? [PERMISSION_MS] : SANDBOX_TRIES }
            : undefined,
          {
            onOutput: handlers.onOutput,
            onRefused: ifCurrent(() => {
              note = message('playground.sandbox');
              setStatus(message('playground.running'));
            }),
            onBlocked: (reason) => {
              ended = true;
              ifCurrent(() => void showProblem({ kind: 'sandbox', reason }))();
            },
            onEnd: (exit) => {
              ended = true;
              handlers.onExit(exit);
            },
          },
        );
        mine.stop = () => {
          remove();
          if (!ended) {
            ended = true;
            handlers.onExit({ reason: 'stopped' });
          }
        };
        if (sandbox) {
          sandboxes.clear = mine.stop;
        }
      }
    } catch (error) {
      if (current === mine) {
        await showProblem(error);
      }
    }
  };

  run.addEventListener('click', () => void start());
  stop.addEventListener('click', () => {
    current.stop();
    showRunning(false);
    setStatus(message('playground.stopped'));
  });
  edit.addEventListener('click', () => {
    for (const source of sources) {
      const lines = source.text.split('\n').length;
      source.field = element('textarea', {
        class: 'tdc-code tdc-play-editor',
        'aria-label': message('playground.editor', { file: source.name }),
        // For a browser with no `field-sizing`.
        rows: String(Math.min(30, Math.max(3, lines))),
        wrap: 'off',
        spellcheck: 'false',
        autocapitalize: 'off',
        autocomplete: 'off',
        autocorrect: 'off',
      });
      source.field.value = source.text;
      source.field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
          event.preventDefault();
          void start();
        }
      });
      source.code.hidden = true;
      source.code.after(source.field);
    }
    edit.hidden = true;
    reset.hidden = false;
    // The caret starts at the end of a new field, and a long last line then hides its start.
    sources[0].field.setSelectionRange(0, 0);
    sources[0].field.focus();
  });
  reset.addEventListener('click', () => {
    for (const source of sources) {
      source.field.remove();
      source.field = null;
      source.code.hidden = false;
    }
    reset.hidden = true;
    edit.hidden = false;
    edit.focus();
  });
}

/**
 * @summary Adds the playground to every example of the page that can run.
 * @param {object} options The options.
 * @param {(key: string, params?: object) => string} options.message Returns a UI message in the language of the page.
 * @param {(pre: HTMLElement) => void} options.addCopy Gives a block of code a button that copies it.
 * @returns {() => void} Closes the connections to the runner. An app calls it when the page goes away.
 */
export function startPlayground({ message, addCopy }) {
  /** One client for each server, so the examples of a page share a connection. */
  const clients = new Map();
  const clientFor = (url) => {
    if (!clients.has(url)) {
      clients.set(
        url,
        createRunnerClient({
          url,
          // WebKrnl's transport loads at the first run, not with the page.
          webkrnl: async () => {
            const [{ Kernel }, { createRealtime, REALTIME_ID }] = await Promise.all([
              import('@webkrnl/core'),
              import('@webkrnl/transport/realtime'),
            ]);
            return { Kernel, createRealtime, REALTIME_ID };
          },
        }),
      );
    }
    return clients.get(url);
  };
  const sandboxes = { clear: () => {} };
  document.querySelectorAll('[data-runner] [data-play]').forEach((item, index) => {
    addPlayground(item, { message, addCopy, clientFor, sandboxes, index });
  });
  const close = () => {
    for (const client of clients.values()) {
      void client.close();
    }
  };
  window.addEventListener('pagehide', close);
  return () => {
    window.removeEventListener('pagehide', close);
    sandboxes.clear();
    close();
  };
}
