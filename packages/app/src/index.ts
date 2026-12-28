/**
 * @fileoverview
 * @summary The public entry point of `@tsdocurator/app`: framework projects that show the docs in a single-page app.
 * @description
 * A framework project is a project of the user (section 18 of `docs/ARCHITECTURE.md`).
 * {@linkcode createApp} writes it one time. After that, {@linkcode writeZone} writes only the generated zone.
 * {@linkcode upgradeApp} brings the changes of a newer template, and keeps the changes of the user:
 *
 * ```text
 *   docs-app/
 *   +-- index.html, package.json, src/App.vue ...   the user
 *   +-- src/tsdocurator/generated/                  tsdocurator: the client, the routes, the types
 *   +-- public/tsdocurator-data/                    tsdocurator: the pages and their files
 *   +-- .tsdocurator/app.json                       the first copy of the template
 * ```
 *
 * @example
 * Make a project, and write the docs into it
 * ```ts
 * createApp({ app: 'docs-app', root: '.', framework: 'vue', title: 'Queues' });
 * const site = generateSite(model, { output: 'records' });
 * writeZone(site, { app: 'docs-app', copies: new Map() });
 * ```
 * @author MathAid
 */

export { AppFolderError, createApp, type ICreateAppOptions } from './create/index.ts';
export { AppRecordError, FRAMEWORKS, type TFramework } from './template/index.ts';
export { hasNewTemplate, upgradeApp, type IUpgradedFile } from './upgrade/index.ts';
export {
  checkZone,
  CODE_FOLDER,
  DATA_FOLDER,
  EditedZoneError,
  writeZone,
  type IZoneOptions,
} from './zone/index.ts';
