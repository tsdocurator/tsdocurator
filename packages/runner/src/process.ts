/**
 * @fileoverview
 * @summary Runs a compiled program in a Node.js process with few rights.
 * @description
 * Each run has its own process and its own temporary folder. The permission model of Node.js
 * lets the program read only that folder. It cannot write files, start programs, or load
 * native add-ons, and it gets no environment variables of the server. Bun and Deno have no such
 * model, so `node.ts` looks for a Node.js that obeys it.
 *
 * ```text
 *   node --permission --allow-fs-read=<folder> --max-old-space-size=256 <folder>/main.mjs
 *     a path of the server in the output --> hidden
 *     stdout, stderr --> onOutput     over the limit --> the process ends
 *     the time is over, or stop() --> the process ends
 * ```
 *
 * This is not a sandbox for a public network: the program can still use the network and the
 * processor. A public server needs containers or virtual machines (R-33).
 * @author MathAid
 */

import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { TExitReason, TOutputStream } from '@tsdocurator/runner-protocol';

import { EXAMPLE_SCHEME } from './compile.ts';
import { programNode } from './node.ts';

/**
 * @summary The end of a program.
 * @public
 */
export interface IProgramExit {
  /** Why it ended. */
  readonly reason: TExitReason;
  /** The exit code, when the program ended by itself. */
  readonly code?: number;
  /** The time of the run, in milliseconds. */
  readonly durationMs: number;
  /** What went wrong, when the program did not start. */
  readonly message?: string;
}

/**
 * @summary The options of {@linkcode startProgram}.
 * @public
 */
export interface IProgramOptions {
  /** The code of one ES module. */
  readonly code: string;
  /** The longest time, in milliseconds. */
  readonly timeoutMs: number;
  /** The largest output over both streams, in bytes. */
  readonly outputBytes: number;
  /** The largest heap, in megabytes. */
  readonly memoryMb: number;
  /** Gets each piece of the output, with no character cut in two. */
  readonly onOutput: (stream: TOutputStream, text: string) => void;
}

/**
 * @summary A running program.
 * @public
 */
export interface IProgram {
  /** Adds input. */
  readonly write: (text: string) => void;
  /** Ends the input. */
  readonly end: () => void;
  /** Ends the program with the reason `stopped`. */
  readonly stop: () => void;
  /** The end of the program, after its last output. */
  readonly done: Promise<IProgramExit>;
}

/**
 * @summary Returns the environment variables of a program.
 * @description
 * On Windows, Node.js adds variables that are missing, such as the name of the user. So they
 * have neutral values here.
 * @param {string} folder The folder of the run.
 * @returns {Record<string, string>} The variables.
 */
function programEnvironment(folder: string): Record<string, string> {
  if (process.platform !== 'win32') {
    return {};
  }
  const root = process.env['SystemRoot'] ?? 'C:\\Windows';
  return {
    SystemRoot: root,
    windir: root,
    SystemDrive: root.slice(0, 2),
    HOMEDRIVE: folder.slice(0, 2),
    HOMEPATH: '\\',
    LOGONSERVER: '',
    PATH: '',
    TEMP: folder,
    USERDOMAIN: '',
    USERNAME: 'runner',
    USERPROFILE: folder,
  };
}

/**
 * @summary Returns the start of a text that fits in a number of bytes, with no character cut in two.
 * @param {string} text The text.
 * @param {number} bytes The number of bytes.
 * @returns {string} The start of the text.
 */
function cutToBytes(text: string, bytes: number): string {
  // A decoder in stream mode leaves out the bytes of a character that is not complete.
  return new TextDecoder().decode(Buffer.from(text, 'utf8').subarray(0, bytes), { stream: true });
}

/**
 * @summary A text that is not for the client, and what the client gets in its place.
 */
interface IHiddenText {
  /** The text to find. */
  readonly find: string;
  /** The text to show. */
  readonly show: string;
}

/**
 * @summary Makes a function that hides the folder of the run in the output.
 * @description
 * A stack trace has the path of the file, and the path has the name of a user of the server.
 * The text comes in pieces, so the function holds back an end that can be the start of a path.
 * @param {string} folder The folder of the run.
 * @returns {(text: string, last: boolean) => string} The function. With `last`, it holds nothing back.
 */
function hideFolder(folder: string): (text: string, last: boolean) => string {
  const hidden: IHiddenText[] = [
    { find: EXAMPLE_SCHEME, show: '' },
    { find: `${pathToFileURL(folder).href}/`, show: '' },
    { find: folder.replaceAll('\\', '\\\\'), show: '/run' },
    { find: folder, show: '/run' },
    { find: folder.replaceAll('\\', '/'), show: '/run' },
  ];
  let held = '';
  return (text, last) => {
    let out = held + text;
    held = '';
    for (const { find, show } of hidden) {
      out = out.replaceAll(find, show);
    }
    if (last) {
      return out;
    }
    let length = 0;
    for (const { find } of hidden) {
      for (let size = Math.min(find.length - 1, out.length); size > length; size -= 1) {
        if (out.endsWith(find.slice(0, size))) {
          length = size;
        }
      }
    }
    held = out.slice(out.length - length);
    return out.slice(0, out.length - length);
  };
}

/**
 * @summary Starts a program.
 *
 * @example
 * Example 1: Print the output
 * ```ts
 * const program = await startProgram({
 *   code: 'console.log("hello");',
 *   timeoutMs: 5000,
 *   outputBytes: 100_000,
 *   memoryMb: 256,
 *   onOutput: (stream, text) => process[stream].write(text),
 * });
 * await program.done; // { reason: 'exit', code: 0, durationMs: 41 }
 * ```
 *
 * @example
 * Example 2: End a program that does not end
 * ```ts
 * program.stop();
 * (await program.done).reason; // 'stopped'
 * ```
 *
 * @param {IProgramOptions} options The code, the limits and the output.
 * @returns {Promise<IProgram>} The program.
 *
 * @throws {Error} When the temporary folder cannot be made, or when there is no Node.js that takes the rights of a program away.
 *
 * @public
 */
export async function startProgram(options: IProgramOptions): Promise<IProgram> {
  const node = await programNode();
  // The permission model compares real paths, and a temporary folder can be a link.
  const folder = await mkdtemp(join(realpathSync.native(tmpdir()), 'tsdocurator-run-'));
  const file = join(folder, 'main.mjs');
  await writeFile(file, options.code);
  const start = performance.now();
  const child = spawn(
    node,
    [
      '--permission',
      `--allow-fs-read=${folder}`,
      `--max-old-space-size=${options.memoryMb}`,
      '--no-warnings',
      '--enable-source-maps',
      file,
    ],
    { cwd: folder, env: programEnvironment(folder), stdio: 'pipe', windowsHide: true },
  );
  let reason: TExitReason = 'exit';
  let message: string | undefined;
  let left = options.outputBytes;
  const end = (why: TExitReason): void => {
    if (reason === 'exit' && child.exitCode === null) {
      reason = why;
      child.kill('SIGKILL');
    }
  };
  const timer = setTimeout(() => end('timeout'), options.timeoutMs);
  for (const stream of ['stdout', 'stderr'] as const) {
    const hide = hideFolder(folder);
    const emit = (text: string): void => {
      if (reason !== 'exit' || text === '') {
        return;
      }
      const size = Buffer.byteLength(text);
      const fits = size <= left ? text : cutToBytes(text, left);
      left -= size;
      if (fits !== '') {
        options.onOutput(stream, fits);
      }
      if (left < 0) {
        end('output-limit');
      }
    };
    child[stream]
      .setEncoding('utf8')
      .on('data', (text: string) => emit(hide(text, false)))
      .on('end', () => emit(hide('', true)));
  }
  child.stdin.on('error', () => {
    // The program ended before it read its input.
  });
  const done = new Promise<IProgramExit>((resolve) => {
    child.on('error', (error) => {
      reason = 'failed';
      message = error.message;
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const durationMs = Math.round(performance.now() - start);
      void rm(folder, { recursive: true, force: true, maxRetries: 3 })
        .catch(() => undefined)
        .then(() =>
          resolve({
            reason,
            durationMs,
            ...(reason === 'exit' && code !== null ? { code } : {}),
            ...(message === undefined ? {} : { message }),
          }),
        );
    });
  });
  return {
    write: (text) => void (child.stdin.writable && child.stdin.write(text)),
    end: () => void child.stdin.end(),
    stop: () => end('stopped'),
    done,
  };
}
