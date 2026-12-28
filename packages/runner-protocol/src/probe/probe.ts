/**
 * @fileoverview
 * @summary A client of the conformance runner: it sends raw messages, and checks each message of the server against the schema.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IChannel, TRunnerTransport } from '../channel/channel.types.ts';
import { openChannel } from '../channel/index.ts';
import { JSONRPC_VERSION, METHOD } from '../messages/messages.const.ts';
import type {
  IInitializeResult,
  IRpcError,
  IRunExitParams,
  IRunOutputParams,
  IRunStartParams,
  IRunStartResult,
  TRequestId,
} from '../messages/messages.types.ts';
import { PARAMS_DEFINITION, RESULT_DEFINITION, schemaProblems } from '../validate/index.ts';
import { after } from './probe.io.ts';
import type { IRawMessage } from './probe.types.ts';
import { expect } from './probe.utils.ts';

/**
 * @summary A raw client: it logs each message of the server and checks it against the schema.
 */
export class Probe {
  /** The messages of the server, in order. */
  readonly messages: IRawMessage[] = [];

  /** The messages that break the schema. */
  readonly problems: string[] = [];

  /** The result of `initialize`. */
  info: IInitializeResult | undefined;

  /** Whether the server closed the channel. */
  closed = false;

  /** The channel. */
  #channel: IChannel | undefined;

  /** The methods of the requests that were sent, by id. */
  readonly #methods = new Map<TRequestId, string>();

  /** What waits for the next message. */
  readonly #waiting = new Set<() => void>();

  /** The number of the next request. */
  #next = 1;

  /** The longest wait for one message. */
  readonly #timeoutMs: number;

  /** @param {number} timeoutMs The longest wait for one message. */
  constructor(timeoutMs: number) {
    this.#timeoutMs = timeoutMs;
  }

  /**
   * @summary Opens the channel.
   * @param {string} url The address.
   * @param {TRunnerTransport} transport The transport.
   * @param {string | undefined} origin The `Origin` header.
   * @returns {Promise<void>}
   */
  async connect(
    url: string,
    transport: TRunnerTransport,
    origin: string | undefined,
  ): Promise<void> {
    this.#channel = await openChannel(url, {
      transport,
      ...(origin === undefined ? {} : { origin }),
      onMessage: (text) => this.#receive(text),
      onClose: () => {
        this.closed = true;
        this.#wake();
      },
    });
  }

  /** Runs everything that waits. */
  #wake(): void {
    for (const wake of [...this.#waiting]) {
      wake();
    }
  }

  /**
   * @summary Logs and checks one message.
   * @param {string} text The text.
   * @returns {void}
   */
  #receive(text: string): void {
    let message: IRawMessage;
    try {
      message = JSON.parse(text) as IRawMessage;
    } catch {
      this.problems.push(`The server sent text that is not JSON: ${text.slice(0, 80)}`);
      return;
    }
    let found: string[];
    if (message.method !== undefined) {
      const definition = PARAMS_DEFINITION[message.method];
      found = definition === undefined ? [] : schemaProblems(definition, message.params);
    } else if (message.error !== undefined) {
      found = schemaProblems('IErrorResponse', message);
    } else {
      const definition = RESULT_DEFINITION[this.#methods.get(message.id ?? '') ?? ''];
      found = [
        ...schemaProblems('IResultResponse', message),
        ...(definition === undefined ? [] : schemaProblems(definition, message.result)),
      ];
    }
    if (found.length > 0) {
      const name = message.method ?? this.#methods.get(message.id ?? '') ?? 'a response';
      this.problems.push(`The message for "${name}" breaks the schema: ${found.join(' ')}`);
    }
    this.messages.push(message);
    if (message.method === METHOD.PING && message.id !== undefined) {
      this.send({ jsonrpc: JSONRPC_VERSION, id: message.id, result: {} });
    }
    this.#wake();
  }

  /**
   * @summary Sends text as it is.
   * @param {string} text The text.
   * @returns {void}
   */
  sendText(text: string): void {
    this.#channel?.send(text);
  }

  /**
   * @summary Sends a message.
   * @param {unknown} message The message.
   * @returns {void}
   */
  send(message: unknown): void {
    this.sendText(JSON.stringify(message));
  }

  /**
   * @summary Sends a notification.
   * @param {string} method The method.
   * @param {unknown} params The parameters.
   * @returns {void}
   */
  notify(method: string, params: unknown): void {
    this.send({ jsonrpc: JSONRPC_VERSION, method, params });
  }

  /**
   * @summary Waits for a message that the server sent, or that it will send.
   * @param {(message: IRawMessage) => boolean} match Finds the message.
   * @param {string} what The message, for the error text.
   * @returns {Promise<IRawMessage>} The first message that matches.
   */
  async wait(match: (message: IRawMessage) => boolean, what: string): Promise<IRawMessage> {
    const end = Date.now() + this.#timeoutMs;
    for (;;) {
      const found = this.messages.find(match);
      if (found !== undefined) {
        return found;
      }
      expect(!this.closed, `The server closed the channel before it sent ${what}.`);
      const left = end - Date.now();
      expect(left > 0, `The server did not send ${what} in ${this.#timeoutMs} ms.`);
      await new Promise<void>((resolve) => {
        const done = (): void => {
          stop();
          this.#waiting.delete(done);
          resolve();
        };
        const stop = after(left, done);
        this.#waiting.add(done);
      });
    }
  }

  /**
   * @summary Sends a request with no wait for its response.
   * @param {string} method The method.
   * @param {unknown} [params] The parameters.
   * @returns {number} The id.
   */
  post(method: string, params?: unknown): number {
    const id = this.#next;
    this.#next += 1;
    this.#methods.set(id, method);
    this.send({
      jsonrpc: JSONRPC_VERSION,
      id,
      method,
      ...(params === undefined ? {} : { params }),
    });
    return id;
  }

  /**
   * @summary Sends a request and waits for its response.
   * @param {string} method The method.
   * @param {unknown} [params] The parameters.
   * @returns {Promise<IRawMessage>} The response.
   */
  request(method: string, params?: unknown): Promise<IRawMessage> {
    const id = this.post(method, params);
    return this.wait(
      (message) => message.id === id && message.method === undefined,
      `the response of ${method}`,
    );
  }

  /**
   * @summary Sends a request that the server must refuse.
   * @param {string} method The method.
   * @param {unknown} params The parameters.
   * @param {number} code The error code.
   * @returns {Promise<IRpcError>} The error.
   */
  async refused(method: string, params: unknown, code: number): Promise<IRpcError> {
    const { error } = await this.request(method, params);
    expect(
      error !== undefined,
      `The server accepted ${method}. It must answer with the error ${code}.`,
    );
    expect(
      error.code === code,
      `${method} gave the error ${error.code} (${error.message}). It must be ${code}.`,
    );
    return error;
  }

  /**
   * @summary Starts a run that must start.
   * @param {IRunStartParams} params The parameters.
   * @returns {Promise<IRunStartResult>} The result.
   */
  async run(params: IRunStartParams): Promise<IRunStartResult> {
    const { result, error } = await this.request(METHOD.RUN_START, params);
    expect(error === undefined, `run/start gave the error ${error?.code} (${error?.message}).`);
    return result as IRunStartResult;
  }

  /**
   * @summary Returns the output of a run until now.
   * @param {string} runId The run.
   * @returns {IRunOutputParams[]} The parameters of each `run/output`.
   */
  output(runId: string): IRunOutputParams[] {
    return this.messages
      .filter((message) => message.method === METHOD.RUN_OUTPUT)
      .map((message) => message.params as IRunOutputParams)
      .filter((params) => params.runId === runId);
  }

  /**
   * @summary Waits for the end of a run.
   * @param {string} runId The run.
   * @returns {Promise<IRunExitParams>} The parameters of `run/exit`.
   */
  async exit(runId: string): Promise<IRunExitParams> {
    const message = await this.wait(
      (item) => item.method === METHOD.RUN_EXIT && (item.params as IRunExitParams).runId === runId,
      'run/exit',
    );
    return message.params as IRunExitParams;
  }

  /** Closes the channel. */
  close(): void {
    this.#channel?.close();
  }
}
