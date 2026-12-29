/**
 * @fileoverview
 * @summary The constants of the data scripts.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { SYMBOL_KIND } from '@tsdocurator/core/model';

/**
 * @summary The UI messages that the scripts of a page show, which the build sends as compiled ICU.
 * @type {readonly string[]}
 */
export const RUNTIME_MESSAGES: readonly string[] = Object.freeze([
  'notice.close',
  'version.all',
  'version.channels',
  'version.is.channel',
  'version.is.prerelease',
  'version.is.release',
  'version.missing',
  'version.newest',
  'version.open',
  'version.openNearest',
  'version.prereleases',
  'version.releases',
  'since.count',
  'notice.file',
  'notice.fileLink',
  'nav.showUnder',
  'nav.modules',
  'search.results',
  'card.place',
  'copy.code',
  'copy.copied',
  'copy.failed',
  'copy.file',
  'copy.output',
  'copy.signature',
  ...[...Object.values(SYMBOL_KIND), 'page', 'resource', 'section', 'example'].map(
    (kind) => `kind.${kind}`,
  ),
]);
