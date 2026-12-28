/**
 * @fileoverview
 * @summary Runs a compiled program in a Node.js process with few rights.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { EXIT_REASON, type TExitReason } from '@tsdocurator/runner-protocol';
import { programNode } from '../node/index.ts';
import { after } from '../runner.io.ts';
import { makeRunFolder, removeRunFolder, spawnProgram } from './process.io.ts';
import type { IProgram, IProgramExit, IProgramOptions } from './process.types.ts';
import { cutToBytes, hideFolder } from './process.utils.ts';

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
 * @throws {NodeMissingError} When there is no Node.js that takes the rights of a program away.
 * @throws {Error} When the temporary folder cannot be made: the error of the system.
 *
 * @public
 */
export async function startProgram(options: IProgramOptions): Promise<IProgram> {
  const node = await programNode();
  const folder = await makeRunFolder(options.code);
  const start = performance.now();
  const child = spawnProgram(node, folder, options.memoryMb);
  let reason: TExitReason = EXIT_REASON.EXIT;
  let message: string | undefined;
  let left = options.outputBytes;
  const end = (why: TExitReason): void => {
    if (reason === EXIT_REASON.EXIT && child.exitCode === null) {
      reason = why;
      child.kill('SIGKILL');
    }
  };
  const stopTimer = after(options.timeoutMs, () => end(EXIT_REASON.TIMEOUT));
  for (const stream of ['stdout', 'stderr'] as const) {
    const hide = hideFolder(folder);
    const emit = (text: string): void => {
      if (reason !== EXIT_REASON.EXIT || text === '') {
        return;
      }
      const size = Buffer.byteLength(text);
      const fits = size <= left ? text : cutToBytes(text, left);
      left -= size;
      if (fits !== '') {
        options.onOutput(stream, fits);
      }
      if (left < 0) {
        end(EXIT_REASON.OUTPUT_LIMIT);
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
      reason = EXIT_REASON.FAILED;
      message = error.message;
    });
    child.on('close', (code) => {
      stopTimer();
      const durationMs = Math.round(performance.now() - start);
      void removeRunFolder(folder).then(() =>
        resolve({
          reason,
          durationMs,
          ...(reason === EXIT_REASON.EXIT && code !== null ? { code } : {}),
          ...(message === undefined ? {} : { message }),
        }),
      );
    });
  });
  return {
    write: (text) => void (child.stdin.writable && child.stdin.write(text)),
    end: () => void child.stdin.end(),
    stop: () => end(EXIT_REASON.STOPPED),
    done,
  };
}
