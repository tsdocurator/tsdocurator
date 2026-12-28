/**
 * @fileoverview
 * @summary The rules that a runner server must keep, one function for each.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { createHash } from 'node:crypto';

import { ERROR_CODE, PROTOCOL_VERSION } from '../messages/index.ts';
import { EXIT_REASON, JSONRPC_VERSION, METHOD, RUNTIME_KIND } from '../messages/messages.const.ts';
import type { IPrepareResult, IRunStartResult } from '../messages/messages.types.ts';
import type { IRawMessage } from '../probe/probe.types.ts';
import { expect } from '../probe/probe.utils.ts';
import { OUTPUT_TEXT } from '../programs/index.ts';
import { UNKNOWN_HASH } from './rules.const.ts';
import { SkipRule } from './rules.error.ts';
import { delay } from './rules.io.ts';
import type { IRuleContext } from './rules.types.ts';
import { initializeParams, programsFor } from './rules.utils.ts';

/**
 * @summary The rules, by name. A rule throws when the server breaks its promise.
 * @type {Readonly<Record<string, (context: IRuleContext) => Promise<void>>>}
 */
export const RULES: Readonly<Record<string, (context: IRuleContext) => Promise<void>>> =
  Object.freeze({
    /** The first request gets the version, the runtimes and the limits. */
    async initialize(context) {
      const probe = await context.start();
      expect(
        probe.info?.protocolVersion === PROTOCOL_VERSION,
        `The version must be ${PROTOCOL_VERSION}.`,
      );
      expect((probe.info?.runtimes.length ?? 0) > 0, 'The server must have one runtime or more.');
      const ids = probe.info?.runtimes.map((runtime) => runtime.id) ?? [];
      expect(new Set(ids).size === ids.length, 'Two runtimes have the same id.');
    },

    /** Every other request waits for `initialize`. */
    async 'not-initialized'(context) {
      const probe = await context.open();
      await probe.refused(
        METHOD.PREPARE,
        { hash: UNKNOWN_HASH, manifest: '{}' },
        ERROR_CODE.NOT_INITIALIZED,
      );
    },

    /** A version that the server does not speak is an error with the versions that it speaks. */
    async 'unsupported-version'(context) {
      const probe = await context.open();
      const error = await probe.refused(
        METHOD.INITIALIZE,
        { ...initializeParams(context.token), protocolVersion: 999 },
        ERROR_CODE.UNSUPPORTED_VERSION,
      );
      expect(
        error.data?.supported?.includes(PROTOCOL_VERSION) === true,
        'data.supported must list the versions of the server.',
      );
    },

    /** A server with a token refuses a client that has none. */
    async unauthorized(context) {
      if (context.token === undefined) {
        throw new SkipRule('No token in the options.');
      }
      const probe = await context.open();
      await probe.refused(METHOD.INITIALIZE, initializeParams(undefined), ERROR_CODE.UNAUTHORIZED);
      const other = await context.open();
      await other.refused(
        METHOD.INITIALIZE,
        initializeParams(`${context.token}x`),
        ERROR_CODE.UNAUTHORIZED,
      );
    },

    /** A page of another origin cannot use the server, and a page with an opaque origin cannot. */
    async origin(context) {
      // Without this, a server that accepts nobody passes.
      await context.start();
      for (const origin of ['https://conformance.invalid', 'null']) {
        let accepted = true;
        try {
          (await context.open(origin)).close();
        } catch {
          accepted = false;
        }
        expect(
          !accepted,
          `The server accepted a client with the origin "${origin}". It must have a list of allowed origins.`,
        );
      }
    },

    /** Text that is not JSON is an error with no id. */
    async 'parse-error'(context) {
      const probe = await context.start();
      probe.sendText('{"jsonrpc":');
      const { error } = await probe.wait(
        (message) => message.id === null,
        'an error with the id null',
      );
      expect(error?.code === ERROR_CODE.PARSE_ERROR, `The code must be ${ERROR_CODE.PARSE_ERROR}.`);
    },

    /** JSON that is not a message is an error. Version 1 has no batches. */
    async 'invalid-request'(context) {
      const probe = await context.start();
      probe.send({ jsonrpc: JSONRPC_VERSION, id: 'x1' });
      const first = await probe.wait(
        (message) => message.id === 'x1' || message.id === null,
        'an error',
      );
      expect(
        first.error?.code === ERROR_CODE.INVALID_REQUEST,
        `A message with no method must give ${ERROR_CODE.INVALID_REQUEST}.`,
      );
      const other = await context.start();
      other.send([{ jsonrpc: JSONRPC_VERSION, id: 'x2', method: 'ping' }]);
      const batch = await other.wait(
        (message) => message.id === null || message.id === 'x2',
        'an error',
      );
      expect(
        batch.error?.code === ERROR_CODE.INVALID_REQUEST,
        `A batch must give ${ERROR_CODE.INVALID_REQUEST}.`,
      );
    },

    /** A request with an unknown method is an error. */
    async 'unknown-method'(context) {
      const probe = await context.start();
      await probe.refused('future/method', {}, ERROR_CODE.METHOD_NOT_FOUND);
    },

    /** A notification never gets a response, and an unknown one changes nothing. */
    async 'unknown-notification'(context) {
      const probe = await context.start();
      const before = probe.messages.length;
      probe.notify('$/future', { any: 1 });
      probe.notify('future/notification', {});
      probe.notify(METHOD.RUN_STOP, { runId: 'no-such-run' });
      await probe.request(METHOD.PING);
      expect(probe.messages.length === before + 1, 'The server answered a notification.');
    },

    /** A field that the server does not know is not an error. */
    async 'unknown-field'(context) {
      const probe = await context.open();
      const { error } = await probe.request(METHOD.INITIALIZE, {
        ...initializeParams(context.token),
        future: { a: 1 },
      });
      expect(
        error === undefined,
        'The server refused a field that it does not know. It must ignore it.',
      );
    },

    /** Parameters that break the schema are an error. */
    async 'invalid-params'(context) {
      const probe = await context.start();
      await probe.refused(METHOD.RUN_START, { runtime: 7 }, ERROR_CODE.INVALID_PARAMS);
    },

    /** `ping` works. */
    async ping(context) {
      const probe = await context.start();
      const { result } = await probe.request(METHOD.PING);
      expect(result !== undefined, 'The result of ping must be {}.');
    },

    /** A runtime that the server does not have is an error. */
    async 'unknown-runtime'(context) {
      const probe = await context.start();
      await probe.refused(
        METHOD.RUN_START,
        { runtime: 'no-such-runtime', files: [{ name: 'main.x', code: '' }], entry: 'main.x' },
        ERROR_CODE.UNKNOWN_RUNTIME,
      );
    },

    /** A file name cannot leave the folder of the run, and the entry is one of the files. */
    async 'file-names'(context) {
      const probe = await context.start();
      const runtime = probe.info?.runtimes[0]?.id ?? '';
      for (const name of [
        '../main.ts',
        'a/../../main.ts',
        '/main.ts',
        'C:/main.ts',
        'a\\main.ts',
        '',
      ]) {
        await probe.refused(
          METHOD.RUN_START,
          { runtime, files: [{ name, code: '' }], entry: name },
          ERROR_CODE.INVALID_PARAMS,
        );
      }
      await probe.refused(
        METHOD.RUN_START,
        { runtime, files: [{ name: 'a.ts', code: '' }], entry: 'b.ts' },
        ERROR_CODE.INVALID_PARAMS,
      );
    },

    /** A source over the limit is an error. */
    async 'source-limit'(context) {
      const probe = await context.start();
      const limit = probe.info?.limits.sourceBytes ?? 0;
      if (limit > 4_000_000) {
        throw new SkipRule('The limit of the server is over 4 MB.');
      }
      const runtime = probe.info?.runtimes[0];
      const name = `main.${runtime?.languages[0] ?? 'ts'}`;
      await probe.refused(
        METHOD.RUN_START,
        { runtime: runtime?.id, files: [{ name, code: ' '.repeat(limit + 1) }], entry: name },
        ERROR_CODE.TOO_LARGE,
      );
    },

    /** The server computes the hash of a manifest again. Else a client can put its packages in the environment of another one. */
    async 'environment-hash'(context) {
      const probe = await context.start();
      await probe.refused(
        METHOD.PREPARE,
        { hash: UNKNOWN_HASH, manifest: '{}' },
        ERROR_CODE.INVALID_PARAMS,
      );
    },

    /** A manifest is prepared, or the server refuses it with a clear error. */
    async 'environment-prepare'(context) {
      const probe = await context.start();
      const manifest = '{"private":true}';
      const hash = `sha256-${createHash('sha256').update(manifest).digest('hex')}`;
      const { error, result } = await probe.request(METHOD.PREPARE, { hash, manifest });
      expect(
        error === undefined || error.code === ERROR_CODE.UNKNOWN_ENVIRONMENT,
        `The error must be ${ERROR_CODE.UNKNOWN_ENVIRONMENT} when the server does not accept a manifest.`,
      );
      if (error === undefined) {
        expect((result as IPrepareResult).hash === hash, 'The result must have the same hash.');
      }
    },

    /** A run in an environment that is not prepared is an error. */
    async 'environment-unknown'(context) {
      const probe = await context.start();
      const { params } = programsFor(probe, context, RUNTIME_KIND.SERVER);
      await probe.refused(
        METHOD.RUN_START,
        { ...params('output'), environment: UNKNOWN_HASH },
        ERROR_CODE.UNKNOWN_ENVIRONMENT,
      );
    },

    /** The output is complete and in order, after the result and before the exit. */
    async output(context) {
      const probe = await context.start();
      const { params } = programsFor(probe, context, RUNTIME_KIND.SERVER);
      const { runId, module } = await probe.run(params('output'));
      expect(module === undefined, 'A "server" runtime must not return a module.');
      const exit = await probe.exit(runId);
      expect(
        exit.reason === EXIT_REASON.EXIT && exit.code === 0,
        `The run must end with the code 0, not ${exit.reason} ${exit.code}.`,
      );
      const output = probe.output(runId);
      expect(
        output.every((item, index) => item.seq === index),
        'The numbers of run/output must be 0, 1, 2 and so on.',
      );
      const text = (stream: string): string =>
        output
          .filter((item) => item.stream === stream)
          .map((item) => item.data)
          .join('');
      expect(
        text('stdout').replaceAll('\r\n', '\n') === OUTPUT_TEXT,
        'stdout is not complete, or a character was cut in two.',
      );
      expect(text('stderr').trim() === 'problem', 'stderr must have the line "problem".');
      const position = (match: (message: IRawMessage) => boolean): number =>
        probe.messages.findIndex(match);
      const started = position(
        (message) => (message.result as IRunStartResult | undefined)?.runId === runId,
      );
      const last = position((message) => message.method === METHOD.RUN_EXIT);
      expect(
        started < position((message) => message.method === METHOD.RUN_OUTPUT),
        'The result of run/start must come before the output.',
      );
      await delay(100);
      expect(
        probe.messages.findLastIndex((message) => message.method === METHOD.RUN_OUTPUT) < last,
        'run/exit must be the last message of the run.',
      );
    },

    /** The exit code reaches the client. */
    async 'exit-code'(context) {
      const probe = await context.start();
      const { runId } = await probe.run(
        programsFor(probe, context, RUNTIME_KIND.SERVER).params('exit'),
      );
      const exit = await probe.exit(runId);
      expect(
        exit.reason === EXIT_REASON.EXIT && exit.code === 3,
        `The exit code must be 3, not ${exit.code} (${exit.reason}).`,
      );
    },

    /** A program reads the input of the client. */
    async stdin(context) {
      const probe = await context.start();
      if (probe.info?.stdin !== true) {
        throw new SkipRule('The server has no input.');
      }
      const { runId } = await probe.run(
        programsFor(probe, context, RUNTIME_KIND.SERVER).params('echo'),
      );
      probe.notify(METHOD.RUN_STDIN, { runId, data: 'one é\n' });
      probe.notify(METHOD.RUN_STDIN, { runId, data: 'two\n', end: true });
      const exit = await probe.exit(runId);
      const text = probe
        .output(runId)
        .map((item) => item.data)
        .join('');
      expect(
        exit.reason === EXIT_REASON.EXIT && text === 'one é\ntwo\n',
        `The program must get the input. It printed ${JSON.stringify(text)}.`,
      );
    },

    /** `run/stop` ends a run. */
    async stop(context) {
      const probe = await context.start();
      const { runId } = await probe.run(
        programsFor(probe, context, RUNTIME_KIND.SERVER).params('loop'),
      );
      await probe.wait((message) => message.method === METHOD.RUN_OUTPUT, 'the first output');
      probe.notify(METHOD.RUN_STOP, { runId });
      const exit = await probe.exit(runId);
      expect(
        exit.reason === EXIT_REASON.STOPPED,
        `The reason must be "stopped", not "${exit.reason}".`,
      );
      probe.notify(METHOD.RUN_STOP, { runId });
      await probe.request(METHOD.PING);
      expect(
        probe.messages.filter((message) => message.method === METHOD.RUN_EXIT).length === 1,
        'A run must end one time.',
      );
    },

    /** A client cannot touch the runs of another client. */
    async isolation(context) {
      const [owner, other] = await Promise.all([context.start(), context.start()]);
      const { runId } = await owner.run(
        programsFor(owner, context, RUNTIME_KIND.SERVER).params('loop'),
      );
      other.notify(METHOD.RUN_STOP, { runId });
      other.notify(METHOD.RUN_STDIN, { runId, end: true });
      await other.request(METHOD.PING);
      await delay(300);
      expect(
        !owner.messages.some((message) => message.method === METHOD.RUN_EXIT),
        'A client ended the run of another client.',
      );
      expect(
        !other.messages.some((message) => message.method === METHOD.RUN_OUTPUT),
        'A client got the output of another client.',
      );
      owner.notify(METHOD.RUN_STOP, { runId });
      await owner.exit(runId);
    },

    /** A run ends after the time that the client asks for. */
    async timeout(context) {
      const probe = await context.start();
      const { runId } = await probe.run({
        ...programsFor(probe, context, RUNTIME_KIND.SERVER).params('loop'),
        timeoutMs: 500,
      });
      const exit = await probe.exit(runId);
      expect(
        exit.reason === EXIT_REASON.TIMEOUT,
        `The reason must be "timeout", not "${exit.reason}".`,
      );
    },

    /** A run ends when its output is over the limit. */
    async 'output-limit'(context) {
      const probe = await context.start();
      const limit = probe.info?.limits.outputBytes ?? 0;
      if (limit > 8_000_000) {
        throw new SkipRule('The limit of the server is over 8 MB.');
      }
      const { runId } = await probe.run(
        programsFor(probe, context, RUNTIME_KIND.SERVER).params('flood'),
      );
      const exit = await probe.exit(runId);
      expect(
        exit.reason === EXIT_REASON.OUTPUT_LIMIT,
        `The reason must be "output-limit", not "${exit.reason}".`,
      );
      const size = Buffer.byteLength(
        probe
          .output(runId)
          .map((item) => item.data)
          .join(''),
      );
      expect(size <= limit, `The server sent ${size} bytes. The limit is ${limit}.`);
    },

    /** Too many runs at the same time are an error, and a run that ends makes room. */
    async 'run-limit'(context) {
      const probe = await context.start();
      const limit = probe.info?.limits.runs ?? 0;
      if (limit > 8) {
        throw new SkipRule('The limit of the server is over 8 runs.');
      }
      const params = programsFor(probe, context, RUNTIME_KIND.SERVER).params('loop');
      const runs: string[] = [];
      for (let index = 0; index < limit; index += 1) {
        runs.push((await probe.run(params)).runId);
      }
      await probe.refused(METHOD.RUN_START, params, ERROR_CODE.RATE_LIMITED);
      for (const runId of runs) {
        probe.notify(METHOD.RUN_STOP, { runId });
        await probe.exit(runId);
      }
      const { runId } = await probe.run(params);
      probe.notify(METHOD.RUN_STOP, { runId });
      await probe.exit(runId);
    },

    /** A source that does not compile is an error with the problems. */
    async 'compile-error'(context) {
      const probe = await context.start();
      const { params } = programsFor(probe, context, RUNTIME_KIND.SERVER);
      const error = await probe.refused(
        METHOD.RUN_START,
        params('broken'),
        ERROR_CODE.COMPILE_FAILED,
      );
      expect(
        (error.data?.diagnostics?.length ?? 0) > 0,
        'data.diagnostics must have the problems.',
      );
    },

    /** A canceled request gets one response: an error, or the result when it was ready already. */
    async cancel(context) {
      const probe = await context.start();
      const { params } = programsFor(probe, context, RUNTIME_KIND.SERVER);
      const id = probe.post(METHOD.RUN_START, params('loop'));
      probe.notify(METHOD.CANCEL, { id });
      const { error, result } = await probe.wait(
        (message) => message.id === id,
        'the response of the canceled request',
      );
      if (error === undefined) {
        const { runId } = result as IRunStartResult;
        probe.notify(METHOD.RUN_STOP, { runId });
        await probe.exit(runId);
      } else {
        expect(
          error.code === ERROR_CODE.CANCELLED,
          `The code must be ${ERROR_CODE.CANCELLED}, not ${error.code}.`,
        );
        await delay(200);
        expect(
          !probe.messages.some((message) => message.method?.startsWith('run/') === true),
          'A canceled run started.',
        );
      }
      expect(
        probe.messages.filter((message) => message.id === id).length === 1,
        'The request got two responses.',
      );
    },

    /** A `web` runtime returns one module for the page, and nothing runs on the server. */
    async web(context) {
      const probe = await context.start();
      const { params } = programsFor(probe, context, RUNTIME_KIND.WEB);
      const { module } = await probe.run(params('loop'));
      expect(
        module !== undefined && module.code.includes('ready'),
        'The result must have the compiled module.',
      );
      expect(
        !/^\s*import\b[^(]/m.test(module.code),
        'The module must have no imports: the page has no packages.',
      );
      await delay(100);
      expect(
        !probe.messages.some((message) => message.method?.startsWith('run/') === true),
        'A "web" run must send no other message.',
      );
    },
  });
