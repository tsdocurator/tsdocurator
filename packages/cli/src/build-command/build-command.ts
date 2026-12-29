/**
 * @fileoverview
 * @summary The commands `build` and `create-app`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, resolve } from 'node:path';

import {
  checkZone,
  createApp,
  DATA_FOLDER,
  hasNewTemplate,
  writeZone,
  type TFramework,
} from '@tsdocurator/app';
import { PROJECT_STATUS, SEVERITY, type IDocModel } from '@tsdocurator/core/model';
import { sandboxPage } from '@tsdocurator/runner-protocol';
import {
  generateSite,
  LATEST,
  readReleases,
  readVersions,
  versionFolder,
  writeSite,
  type IGeneratedSite,
  type IGenerateOptions,
} from '@tsdocurator/site';

import { SECOND } from '../cli.const.ts';
import { environment, git } from '../cli.io.ts';
import type { IOutput } from '../cli.types.ts';
import type { ICommand } from '../command/command.types.ts';
import { appProblem, BOTH_FOLDERS, outFolder, rootManifest, shownPath } from '../command/index.ts';
import { ConfigError } from '../config/index.ts';
import { createModel } from '../model/index.ts';
import { commitOf } from '../release-sources/index.ts';
import {
  factsFolder,
  hasOtherPages,
  isLoopback,
  protectedFolder,
  siteOptions,
} from '../site-options/index.ts';
import type { ISiteOptions } from '../site-options/site-options.types.ts';
import { siteVersion } from '../site-version/index.ts';
import type { ISiteVersion } from '../site-version/site-version.types.ts';
import type { IBuildPlace } from './build-command.types.ts';

/**
 * @summary Returns the date of the code of a workspace, for the list of the versions.
 * @description
 * It is the date of the commit, so a second build of the same commit gives the same site. For
 * a workspace with no git, it is the date of the build. `SOURCE_DATE_EPOCH` wins over both, as
 * in other build tools.
 * @param {string} root The workspace root.
 * @returns {string} The date, `YYYY-MM-DD`, in UTC.
 */
function codeDate(root: string): string {
  const epoch = environment()['SOURCE_DATE_EPOCH'];
  let time = epoch !== undefined && /^\d+$/.test(epoch) ? Number(epoch) : undefined;
  if (time === undefined) {
    // No signature check, because it starts the program that the git config names.
    const { ok, text } = git(root, ['-c', 'log.showSignature=false', 'log', '-1', '--format=%ct']);
    const seconds = ok ? text : '';
    time = /^\d+$/.test(seconds) ? Number(seconds) : Date.now() / SECOND;
  }
  return new Date(time * SECOND).toISOString().slice(0, 10);
}

/**
 * @summary Writes the errors of a model, and tells if the model is good enough for a site.
 * @param {IDocModel} model The model.
 * @param {IOutput} output The streams.
 * @returns {boolean} `false` when a package failed and none was read.
 */
function isUsable(model: IDocModel, output: IOutput): boolean {
  for (const problem of model.diagnostics.filter((each) => each.severity === SEVERITY.ERROR)) {
    const place = problem.file ?? problem.project;
    output.stderr.write(`error: ${place === undefined ? '' : `${place}: `}${problem.message}\n`);
  }
  return (
    !model.projects.some((project) => project.status === PROJECT_STATUS.FAILED) ||
    model.projects.some((project) => project.status === PROJECT_STATUS.DOCUMENTED)
  );
}

/**
 * @summary Returns the address of the source code for the pages, with the commit of today when the address needs one.
 * @param {string} root The workspace root.
 * @param {IGenerateOptions['source']} source The address of the config.
 * @param {(message: string) => unknown} warn Gets a problem.
 * @returns {Pick<IGenerateOptions, 'source'>} The option. It is empty when the pages can have no links to the source.
 */
function sourceOf(
  root: string,
  source: IGenerateOptions['source'],
  warn: (message: string) => unknown,
): Pick<IGenerateOptions, 'source'> {
  if (source === undefined) {
    return {};
  }
  if (!source.url.includes('{commit}')) {
    return { source };
  }
  const commit = commitOf(root, 'HEAD');
  if (commit === undefined) {
    warn(
      'site.source: the workspace has no commit in git, so the pages have no links to the source. Use a branch in place of {commit}.',
    );
    return {};
  }
  return { source: { ...source, commit } };
}

/**
 * @summary Writes the pages of a build to their folders.
 * @param {ICommand} command The command.
 * @param {IGeneratedSite} site The pages.
 * @param {IBuildPlace} place The folders.
 * @param {string | undefined} title The title of the site.
 * @throws {Error} When a folder cannot be written.
 */
function writePages(
  { root, values, output }: ICommand,
  site: IGeneratedSite,
  { out, app, isNew, closed, versions }: IBuildPlace,
  title: string | undefined,
): void {
  const inRoot = (copies: ReadonlyMap<string, string>): ReadonlyMap<string, string> =>
    // The logo and the favicon have an absolute path already.
    new Map([...copies].map(([path, file]) => [path, resolve(root, file)] as const));
  // First, so the public site never asks for a page that the content server does not have yet.
  if (closed !== undefined && site.protectedPart !== undefined) {
    const { files, copies } = site.protectedPart;
    const count = writeSite(files, closed, { replace: [site.folder], copies: inRoot(copies) });
    output.stderr.write(
      `Wrote ${count} protected files to ${closed}. Give them only to the content server, never to a public web server.\n`,
    );
  }
  const copies = inRoot(site.copies);
  if (app !== undefined && isNew) {
    const framework = values.framework as TFramework;
    const files = createApp({ app, root, framework, title: title ?? 'Documentation' });
    output.stderr.write(`Wrote a ${framework} project (${files.length} files) to ${app}.\n`);
  }
  const count =
    app === undefined
      ? writeSite(site.files, out, { replace: [site.folder, LATEST], copies })
      : writeZone(site, { app, copies, versions, isForced: values.force });
  output.stderr.write(`Wrote ${count} files to ${app ?? out}.\n`);
}

/**
 * @summary Writes the page in which the examples of the web runtime run, when the site needs one.
 * @param {string | undefined} sandbox The address of the page, from the config.
 * @param {string} site The folder of the site, or of the framework project.
 * @param {IOutput} output The streams.
 * @throws {Error} When the folder cannot be written.
 */
function writeSandbox(sandbox: string | undefined, site: string, output: IOutput): void {
  // The runner gives the page on the computer of the reader.
  if (sandbox === undefined || isLoopback(sandbox)) {
    return;
  }
  // Never in the site, because a program on the origin of the docs can read their storage (R-22).
  // The folder "public" of a framework project is a part of its site.
  const folder = `${site}-sandbox`;
  writeSite(new Map([['index.html', sandboxPage(sandbox)]]), folder);
  output.stderr.write(`Wrote the sandbox page to ${folder}. Put it at ${sandbox}\n`);
}

/**
 * @summary Writes the docs of a workspace: a static site, or the data of a framework project.
 * @param {ICommand} command The command.
 * @param {boolean} isNew `true` for `create-app`, which also writes the framework project.
 * @returns {Promise<number>} The exit code: 2 for wrong options, 1 when no site was written, else 0.
 */
export async function buildCommand(command: ICommand, isNew: boolean): Promise<number> {
  const { root, loaded, values, output } = command;
  const { config } = loaded;
  const fail = (code: number, message: string): number => {
    output.stderr.write(`${message}\n`);
    return code;
  };
  const warn = (message: string): unknown => output.stderr.write(`warning: ${message}\n`);
  const manifest = rootManifest(root);
  const named = values['version-name'] ?? config.version;
  const channel = (values.channel ?? config.channel) || undefined;
  const app =
    values.app !== undefined ? resolve(values.app) : isNew ? join(root, 'docs-app') : undefined;
  const problem =
    app !== undefined && values.out !== undefined
      ? BOTH_FOLDERS
      : appProblem(app, isNew, values.framework);
  if (problem !== undefined) {
    return fail(2, problem);
  }
  const out = app === undefined ? outFolder(loaded, values.out) : join(app, DATA_FOLDER);
  let fromConfig: ISiteOptions;
  let closed: string | undefined;
  try {
    versionFolder(channel ?? named ?? 'current');
    // The whole folder of a framework project can go to a web server, also its public folder.
    closed = protectedFolder(loaded, app ?? out);
    if (closed !== undefined && hasOtherPages(closed, app !== undefined)) {
      return fail(
        2,
        `The folder ${closed} has the protected pages of ${app === undefined ? 'a framework project' : 'a static site'}, and this build would remove them. Each one needs its own folder: remove "signIn.out" from the config, or use another config.`,
      );
    }
    fromConfig = await siteOptions(loaded);
  } catch (error) {
    if (error instanceof ConfigError || error instanceof RangeError) {
      return fail(2, error.message);
    }
    throw error;
  }
  if (app !== undefined && !isNew && !values.force) {
    try {
      checkZone(app);
    } catch (error) {
      return fail(1, (error as Error).message);
    }
  }

  const title = values.title ?? config.title ?? manifest.name;
  const model = await createModel(root, command.model);
  // A site with no symbol must not replace a good one, for example when TypeScript is missing.
  if (!isUsable(model, output)) {
    return fail(1, 'No package could be read, so the site stays as it is.');
  }
  let found: ISiteVersion;
  try {
    found =
      named === undefined
        ? siteVersion(model.projects, {
            ...(manifest.version === undefined ? {} : { root: manifest.version }),
            ...(config.versionPackage === undefined ? {} : { package: config.versionPackage }),
          })
        : { version: named };
    versionFolder(channel ?? found.version);
  } catch (error) {
    return fail(2, (error as Error).message);
  }

  const { version, warning } = found;
  const { source, ...siteConfig } = fromConfig.options;
  const shownSource = sourceOf(root, source, warn);
  const versions = readVersions(out, warn);
  const site = generateSite(model, {
    ...siteConfig,
    ...shownSource,
    ...(app === undefined ? {} : { output: 'records' }),
    version,
    ...(channel === undefined ? {} : { channel }),
    date: codeDate(root),
    versions,
    ...(closed === undefined ? {} : { protectedVersions: readVersions(closed, warn) }),
    releases: readReleases(factsFolder(loaded, out, closed), warn),
    ...(title === undefined ? {} : { title }),
  });
  try {
    const place = {
      out,
      isNew,
      versions,
      ...(app === undefined ? {} : { app }),
      ...(closed === undefined ? {} : { closed }),
    };
    writePages(command, site, place, title);
    writeSandbox(fromConfig.options.playground?.sandbox, app ?? out, output);
    for (const each of [
      ...(warning === undefined ? [] : [warning]),
      ...fromConfig.warnings,
      ...site.warnings,
    ]) {
      warn(each);
    }
    if (app !== undefined && hasNewTemplate(app)) {
      output.stderr.write(
        `This tsdocurator has a newer template for ${app}. "tsdocurator upgrade-app" brings its changes and keeps yours.\n`,
      );
    }
    if (app !== undefined && isNew) {
      output.stdout.write(
        `\nThe project is ready. Next:\n  cd ${shownPath(app)}\n  npm install\n  npm run dev\nIts README.md says which files are yours.\n`,
      );
    }
  } catch (error) {
    return fail(1, (error as Error).message);
  }
  return 0;
}
