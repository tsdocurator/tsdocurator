/**
 * @fileoverview
 * @summary The client of the runner protocol: it sends an example to a server and gets its output.
 * @description
 * WebKrnl's Realtime keeps the socket: it opens it, sends the heartbeat and tries again. Its
 * protocol is a parameter, so this file gives it one that writes JSON-RPC 2.0 messages:
 *
 * ```text
 *   Realtime                       the wire
 *   publish(TOPIC, message)  -->   {"jsonrpc":"2.0","id":1,"method":"run/start", ...}
 *   ping                     -->   {"jsonrpc":"2.0","id":"heartbeat","method":"ping"}
 *   subscribe, unsubscribe   -->   nothing: the protocol has no topics
 *
 *   first try: WebSocket     second try: HTTP with server-sent events (same host and path)
 * ```
 *
 * A session of the server ends with its socket. So after a lost connection, this client does
 * not come back by itself: the next run connects and starts with `initialize` again.
 *
 * The page gives WebKrnl and the browser functions as parameters, so the tests run this file
 * in Node.js against the reference server.
 * @author MathAid
 */

/** The version of the protocol. */
const PROTOCOL_VERSION = 1;

/** The topic of Realtime that carries the messages. The server never sees it. */
const TOPIC = 'runner';

/** The id of the heartbeat requests. */
const HEARTBEAT = 'heartbeat';

/** The time with no run after which the client leaves the server, in milliseconds. */
const IDLE_MS = 120_000;

/** The longest time to connect, in milliseconds. The page gives more while the browser asks the reader. */
const CONNECT_MS = 15_000;

/**
 * @summary A problem that the page shows to the reader.
 * @description
 * `kind` is `unreachable` (no server), `lost` (the connection ended) or `refused` (the server
 * answered with an error). For `refused`, `code` and `data` are those of the protocol.
 */
export class RunnerClientError extends Error {
  /**
   * @summary Makes the error.
   * @param {'unreachable' | 'lost' | 'refused'} kind What happened.
   * @param {string} message One sentence.
   * @param {number} [code] The error code of the protocol.
   * @param {object} [data] The details of the protocol.
   */
  constructor(kind, message, code, data) {
    super(message);
    this.name = 'RunnerClientError';
    this.kind = kind;
    this.code = code;
    this.data = data || {};
  }
}

/** The protocol for Realtime: its frames as JSON-RPC messages. */
const JSON_RPC = {
  encode(frame) {
    if (frame.type === 'publish') {
      return JSON.stringify(frame.data);
    }
    // The socket below sends no empty text.
    return frame.type === 'ping'
      ? JSON.stringify({ jsonrpc: '2.0', id: HEARTBEAT, method: 'ping' })
      : '';
  },
  decode(raw) {
    let message;
    try {
      message = JSON.parse(String(raw));
    } catch {
      return null;
    }
    return message.id === HEARTBEAT
      ? { type: 'pong' }
      : { type: 'message', topic: TOPIC, data: message };
  },
};

/**
 * @summary Returns the address of the server for one transport.
 * @param {string} url The address of the config, with `ws`, `wss`, `http` or `https`.
 * @param {'ws' | 'http'} scheme The scheme, with no `s`.
 * @returns {string} The address.
 */
function addressFor(url, scheme) {
  return url.replace(/^(?:ws|http)(s?):/i, `${scheme}$1:`);
}

/**
 * @summary Opens the socket that Realtime uses, on the transport of the current try.
 * @param {string} url The address of the config.
 * @param {{ value: 'websocket' | 'http' }} transport The transport. A socket that does not open changes it for the next try.
 * @param {{ WebSocket: Function, EventSource: Function, fetch: Function }} browser The browser functions.
 * @returns {object} The socket.
 */
function openSocket(url, transport, browser) {
  const kind = transport.value;
  const socket = {
    readyState: 0,
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send: () => {},
    close: () => {},
  };
  const opened = () => {
    socket.readyState = 1;
    socket.onopen?.({});
  };
  const closed = (code) => {
    if (socket.readyState === 3) {
      return;
    }
    if (socket.readyState === 0) {
      transport.value = kind === 'websocket' ? 'http' : 'websocket';
    }
    socket.readyState = 3;
    socket.onclose?.({ code });
  };
  if (kind === 'websocket') {
    const raw = new browser.WebSocket(addressFor(url, 'ws'));
    raw.onopen = opened;
    raw.onmessage = (event) => socket.onmessage?.({ data: event.data });
    raw.onclose = (event) => closed(event.code);
    socket.send = (text) => {
      if (text !== '') {
        raw.send(text);
      }
    };
    socket.close = (code) => raw.close(code);
    return socket;
  }
  const address = addressFor(url, 'http');
  const source = new browser.EventSource(address);
  let post;
  // One request after the other keeps the order of the messages.
  let last = Promise.resolve();
  const end = (code) => {
    source.close();
    closed(code);
  };
  source.addEventListener('session', (event) => {
    post = new URL(JSON.parse(event.data).post, address);
    if (post.origin === new URL(address).origin) {
      opened();
    } else {
      end(1002);
    }
  });
  source.onmessage = (event) => socket.onmessage?.({ data: event.data });
  // An event source connects again by itself, but the session of the server is gone.
  source.onerror = () => end(1006);
  socket.send = (text) => {
    if (text === '') {
      return;
    }
    last = last.then(async () => {
      if (socket.readyState !== 1) {
        return;
      }
      try {
        const response = await browser.fetch(post.href, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: text,
        });
        if (!response.ok) {
          end(1011);
        }
      } catch {
        end(1006);
      }
    });
  };
  socket.close = () => end(1000);
  return socket;
}

/**
 * @summary Makes a client for one server. It does not connect before the first use.
 * @param {object} options The options.
 * @param {string} options.url The address of the server.
 * @param {() => Promise<{ Kernel: Function, createRealtime: Function, REALTIME_ID: string }>} options.webkrnl Loads WebKrnl.
 * @param {object} [options.browser] `WebSocket`, `EventSource` and `fetch`. Default: those of the page.
 * @param {number} [options.idleMs] The time with no run after which the client leaves the server.
 * @returns {object} The client: `connect`, `prepare`, `start` and `close`.
 */
export function createRunnerClient(options) {
  const browser = options.browser || {
    WebSocket: globalThis.WebSocket,
    EventSource: globalThis.EventSource,
    fetch: (...args) => globalThis.fetch(...args),
  };
  /** The open connection, or the one that opens. */
  let connection;
  /** The transport of the next try. It stays the one that worked. */
  const transport = { value: 'websocket' };

  const open = async (connectMs) => {
    const { Kernel, createRealtime, REALTIME_ID } = await options.webkrnl();
    const kernel = new Kernel([
      createRealtime({
        url: options.url,
        protocol: JSON_RPC,
        socket: () => openSocket(options.url, transport, browser),
        // A function cannot go to a worker, so the socket stays on the page.
        hosts: ['virtual'],
        autoConnect: false,
        // The first try is one transport, and the second try is the other one.
        retry: { retries: 1, baseMs: 100 },
      }),
    ]);
    await kernel.start();
    const realtime = kernel.unit(REALTIME_ID).control;
    /** The requests with no response, by id. */
    const pending = new Map();
    /** What gets the messages of each run, by run id. */
    const runs = new Map();
    let next = 0;
    let idle;
    let ended = false;

    const end = (error) => {
      if (ended) {
        return;
      }
      ended = true;
      clearTimeout(idle);
      if (connection === self) {
        connection = undefined;
      }
      for (const { reject } of pending.values()) {
        reject(error);
      }
      for (const run of runs.values()) {
        run.onLost(error);
      }
      pending.clear();
      runs.clear();
      void kernel.stop();
    };
    const lost = () => end(new RunnerClientError('lost', 'The connection to the runner ended.'));
    const rest = () => {
      clearTimeout(idle);
      if (runs.size === 0 && pending.size === 0) {
        idle = setTimeout(lost, options.idleMs || IDLE_MS);
      }
    };
    const send = (message) =>
      realtime.commands.publish(TOPIC, { jsonrpc: '2.0', ...message }).catch(lost);

    realtime.commands.subscribe(TOPIC, (message) => {
      if (message.method === 'run/output') {
        runs.get(message.params.runId)?.onOutput(message.params.stream, message.params.data);
      } else if (message.method === 'run/exit') {
        const run = runs.get(message.params.runId);
        runs.delete(message.params.runId);
        run?.onExit(message.params);
        rest();
      } else if (message.method === 'ping') {
        void send({ id: message.id, result: {} });
      } else if (pending.has(message.id)) {
        const request = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) {
          const { code, message: text, data } = message.error;
          request.reject(new RunnerClientError('refused', text, code, data));
        } else {
          // Now, not in a later task: the next message can be the output of this run.
          request.onResult?.(message.result);
          request.resolve(message.result);
        }
        rest();
      }
    });

    const request = (method, params, onResult) => {
      next += 1;
      const id = next;
      const promise = new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject, onResult });
      });
      clearTimeout(idle);
      void send({ id, method, params });
      return { id, promise };
    };

    const self = { request, send, runs, end };
    await new Promise((resolve, reject) => {
      const view = realtime.views.state;
      let tried = false;
      let timer;
      const settle = (action) => {
        clearTimeout(timer);
        stop();
        action();
      };
      const refuse = () =>
        settle(() => {
          void kernel.stop();
          reject(new RunnerClientError('unreachable', 'The runner does not answer.'));
        });
      const check = () => {
        const { status } = view.getSnapshot();
        if (status === 'open') {
          settle(resolve);
        } else if (status !== 'closed') {
          tried = true;
        } else if (tried) {
          refuse();
        }
      };
      const stop = view.subscribe(check);
      timer = setTimeout(refuse, connectMs || CONNECT_MS);
      realtime.commands.connect().catch(refuse);
    });
    realtime.views.state.subscribe(() => {
      if (realtime.views.state.getSnapshot().status !== 'open') {
        lost();
      }
    });
    try {
      self.info = await request('initialize', {
        protocolVersion: PROTOCOL_VERSION,
        client: { name: 'tsdocurator-site', version: '1' },
      }).promise;
    } catch (error) {
      end(error);
      throw error;
    }
    return self;
  };

  /** Returns the open connection, or opens one. */
  const connected = async (connectMs) => {
    if (connection === undefined) {
      const opening = open(connectMs);
      connection = opening;
      try {
        const opened = await opening;
        // The connection can end before this line.
        connection = connection === opening ? opened : connection;
      } catch (error) {
        if (connection === opening) {
          connection = undefined;
        }
        throw error;
      }
      return opening;
    }
    return connection;
  };

  return {
    /** Connects, and returns the runtimes and the limits of the server. */
    async connect(connectMs) {
      return (await connected(connectMs)).info;
    },

    /** Installs an environment, when the server does not have it. `onInstall` runs before the wait. */
    async prepare(hash, loadManifest, onInstall) {
      const current = await connected();
      if (!current.info.environments.includes(hash)) {
        onInstall?.();
        const manifest = await loadManifest();
        await current.request('environment/prepare', { hash, manifest }).promise;
        current.info = { ...current.info, environments: [...current.info.environments, hash] };
      }
    },

    /** Starts a run. The handlers get the output and the end, also when the connection ends. */
    async start(params, handlers) {
      const current = await connected();
      const { id, promise } = current.request('run/start', params, (result) => {
        if (result.module === undefined) {
          current.runs.set(result.runId, handlers);
        }
      });
      const cancel = () => void current.send({ method: '$/cancelRequest', params: { id } });
      handlers.signal?.addEventListener('abort', cancel, { once: true });
      try {
        const result = await promise;
        return {
          runId: result.runId,
          module: result.module,
          stop: () => void current.send({ method: 'run/stop', params: { runId: result.runId } }),
        };
      } finally {
        handlers.signal?.removeEventListener('abort', cancel);
      }
    },

    /** Leaves the server, which ends the runs. */
    async close() {
      const current = await connection;
      current?.end(new RunnerClientError('lost', 'The page left the runner.'));
    },
  };
}
