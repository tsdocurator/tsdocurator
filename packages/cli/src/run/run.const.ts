/**
 * @fileoverview
 * @summary The constants of the commands.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { IModelDiagnostic } from '@tsdocurator/core/model';

/**
 * @summary The text of `tsdocurator --help`.
 * @type {string}
 */
export const HELP = `Usage: tsdocurator <command> [root] [options]

Commands:
  json                  Write the linked documentation model as JSON.
  lint                  Print the problems of the build and of the lint rules.
  doctor                Check the workspace and each config before a build.
  build                 Write the static documentation site, or the docs of a
                        framework project (--app).
  create-app            Write a new project that shows the docs in a single-page
                        app (--framework). It is yours to change.
  upgrade-app           Bring the changes of a newer template into that project. Your
                        changes stay. It names each file that needs a decision.
  i18n extract          Write the translation catalog of each target locale:
                        new parts, changed parts (stale) and removed parts.
  releases              List the past releases from git, npm and GitHub, and the ones
                        that have docs. It writes nothing.
  releases build [v...] Build the docs of past releases from their commits: the ones
                        that the config chooses, or the versions that you name.
  serve [folder]        Serve a built site on 127.0.0.1. Default folder: docs-out.

Options:
  --out <path>          json: write to this file instead of standard output.
                        build: the output folder. Default: docs-out. A sandbox page
                        for web examples goes to <path>-sandbox.
  --version-name <v>    build: the version, and its folder in the site. Default: the
                        version that the published packages share, else "current".
  --framework <name>    create-app: vue, react, svelte, astro, angular or vanilla
                        (plain TypeScript).
  --app <folder>        create-app: the folder of the new project. Default: docs-app
                        in the root.
                        upgrade-app: the project. Default: docs-app in the root.
                        build, releases: write the docs into this framework project,
                        in place of a static site. Only its generated files change.
  --force               With --app: replace the generated files that you changed.
  --channel <name>      build: write to the folder of a channel, such as canary, and
                        replace the build before it. An empty name is no channel.
  --root <folder>       releases: the workspace root. Default: the current folder.
  --title <text>        build: the title of the site. Default: the name in the
                        root package.json, else "Documentation".
  --port <n>            serve: the port. Default: 4173.
  --locale <locale>     i18n extract: only this target locale.
  --strict              lint: exit with code 1 also for warnings.
  --format <text|json>  lint, releases: the output format. Default: text.
  --workers <n>         The number of worker threads. 0 runs in one thread.
  --typescript <name>   A package name or path of the TypeScript to use. It resolves
                        from the current folder.
  --config <file>       The config file. Default: the first of tsdocurator.config.ts,
                        .mts, .mjs, .js, .json, .yaml and .yml in the root.
  --help                Show this text.

Options on the command line win over the config file.
`;

/**
 * @summary The order of severities in the lint output.
 * @type {Readonly<Record<IModelDiagnostic['severity'], number>>}
 */
export const SEVERITY_ORDER: Readonly<Record<IModelDiagnostic['severity'], number>> = Object.freeze(
  {
    /** Errors first. */
    error: 0,
    /** Then warnings. */
    warning: 1,
    /** Then suggestions. */
    info: 2,
  },
);
