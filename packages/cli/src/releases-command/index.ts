/**
 * @fileoverview
 * @summary The command `tsdocurator releases`: lists the past releases of a project, and builds the docs that the site does not have (P-033).
 * @description
 * ```text
 *   tsdocurator releases                     the list. It writes nothing.
 *   tsdocurator releases build               builds the releases that the options choose
 *   tsdocurator releases build 1.0.0 1.1.0   builds these releases, whatever the options say
 * ```
 *
 * With `--app`, the releases go into a framework project in place of a static site.
 *
 * `build` also writes `releases.json`, so the page of the releases shows the dates, the npm
 * tags, the deprecations and the notes (see `releases.ts` of `@tsdocurator/site`).
 *
 * @example
 * Build the docs of the past releases
 * ```ts
 * await run(['releases', 'build', '--root', '/repo', '--out', 'docs-out'], output);
 * ```
 * @author MathAid
 */

export { releasesCommand } from './releases-command.ts';
export type { IReleasesCommand } from './releases-command.types.ts';
