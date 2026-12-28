/**
 * @fileoverview
 * @summary The build side of the playground: which examples can run, on which runtimes, and with which packages (milestone M9.2).
 * @description
 * tsdocurator does not compile or run an example (P-032). With a runner server in the config, the
 * build marks the examples that the server can run, and the script of the page adds Run and
 * Edit to them. With no server, there is no mark and the site has no code of the playground.
 *
 * ```text
 *   runtime of the example      runtimes of the config ["node", "web"]
 *   any                    -->  node web
 *   browser                -->  web
 *   none                   -->  no mark
 * ```
 *
 * An environment is a `package.json` for some of the example files. The build puts its text in
 * the site and its hash in the page, and the server computes the hash again.
 *
 * @example
 * The plan of a site with one environment
 * ```ts
 * const plan = planPlayground({ server: 'wss://run.example.com', environments: [{ manifest }] }, '1.0.0');
 * plan.runtimesOf('any'); // ['node', 'web']
 * ```
 * @author MathAid
 */

import type { TExampleRuntime } from '@tsdocurator/core/model';
import { environmentHash, manifestText } from '@tsdocurator/runner-protocol';
import { globToRegExp } from '@tsdocurator/workspace';

/**
 * @summary The packages of some example files.
 * @public
 */
export interface IPlaygroundEnvironment {
  /** The text of the `package.json`. */
  readonly manifest: string;
  /** Globs of the example files that use it, relative to the workspace root. Default: every example file. */
  readonly files?: readonly string[];
}

/**
 * @summary The options of the playground.
 * @public
 */
export interface IPlaygroundOptions {
  /** The address of the runner server: `wss:` or `https:`, or `ws:` or `http:` for a server on the computer of the reader. */
  readonly server: string;
  /** The address of the sandbox page, on another origin than the site. Its `web` examples have storage. Default: none, and the browser gives them no storage. */
  readonly sandbox?: string;
  /** The runtimes that a reader can choose, the first one selected. `web` runs in the page. Default: `["node", "web"]`. */
  readonly runtimes?: readonly string[];
  /** The packages of the examples. The first one that matches a file is used. A file with none uses the packages of the server. */
  readonly environments?: readonly IPlaygroundEnvironment[];
}

/**
 * @summary An environment in the site.
 * @internal
 */
export interface IPlannedEnvironment {
  /** The hash of the manifest, as the protocol writes it. */
  readonly hash: string;
  /** The output path of the manifest. */
  readonly path: string;
  /** The text of the manifest. */
  readonly text: string;
}

/**
 * @summary The playground of a site.
 * @internal
 */
export interface IPlaygroundPlan {
  /** The address of the runner server. */
  readonly server: string;
  /** The address of the sandbox page. */
  readonly sandbox?: string;
  /** The environments, in the order of the options. */
  readonly environments: readonly IPlannedEnvironment[];
  /** Returns the runtimes for an example with a runtime of the model. Empty when it cannot run. */
  readonly runtimesOf: (runtime: TExampleRuntime) => readonly string[];
  /** Returns the environment of an example file, or `undefined` for the packages of the server. */
  readonly environmentOf: (file: string) => IPlannedEnvironment | undefined;
}

/**
 * @summary The id of the runtime that runs in the page of the reader.
 * @type {string}
 */
const WEB_RUNTIME = 'web';

/**
 * @summary The runtimes of a config that names none: those of the reference server.
 * @type {readonly string[]}
 */
const DEFAULT_RUNTIMES: readonly string[] = ['node', WEB_RUNTIME];

/**
 * @summary The scripts of the playground in the assets of this package, which a site with no server does not have. `sandboxScripts` of the protocol gives the two of the frame.
 * @type {ReadonlySet<string>}
 * @internal
 */
export const PLAYGROUND_SCRIPTS: ReadonlySet<string> = new Set([
  'js/playground.js',
  'js/runner-client.js',
]);

/**
 * @summary Makes the plan of the playground.
 *
 * @example
 * Example 1: No environment
 * ```ts
 * planPlayground({ server: 'ws://127.0.0.1:4280' }, '1.0.0').environmentOf('src/EXAMPLES.md'); // undefined
 * ```
 *
 * @example
 * Example 2: Only server runtimes
 * ```ts
 * planPlayground({ server, runtimes: ['node'] }, '1.0.0').runtimesOf('browser'); // []
 * ```
 *
 * @param {IPlaygroundOptions} options The options.
 * @param {string} version The version folder of the site.
 * @returns {IPlaygroundPlan} The plan.
 *
 * @internal
 */
export function planPlayground(options: IPlaygroundOptions, version: string): IPlaygroundPlan {
  const runtimes = options.runtimes ?? DEFAULT_RUNTIMES;
  const environments = (options.environments ?? []).map((environment) => {
    const text = manifestText(environment.manifest);
    const hash = environmentHash(text);
    return {
      globs: (environment.files ?? ['**']).map(globToRegExp),
      planned: {
        hash,
        path: `${version}/data/environments/${hash.replace('sha256-', '').slice(0, 16)}.json`,
        text,
      },
    };
  });
  return {
    server: options.server,
    ...(options.sandbox === undefined ? {} : { sandbox: options.sandbox }),
    environments: environments.map(({ planned }) => planned),
    runtimesOf: (runtime) =>
      runtime === 'none'
        ? []
        : runtime === 'browser'
          ? runtimes.filter((id) => id === WEB_RUNTIME)
          : runtimes,
    environmentOf: (file) =>
      environments.find(({ globs }) => globs.some((glob) => glob.test(file)))?.planned,
  };
}
