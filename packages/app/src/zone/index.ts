/**
 * @fileoverview
 * @summary Writes the generated zone of a framework project, and nothing else (R-38).
 * @description
 * The zone has two folders, with different rules:
 *
 * | Folder                       | Has                              | A file that the user changed        |
 * | ---------------------------- | -------------------------------- | ----------------------------------- |
 * | `src/tsdocurator/generated/` | the client, the routes, the types | stops the build, which names the file |
 * | `public/tsdocurator-data/`   | the pages, the styles, the icons | the build replaces it, as in a static site |
 *
 * `manifest.json` in the first folder has the hash of each file. A file whose hash is not in it
 * has a change of the user. The new hashes go into the manifest before the files, so a build that
 * stops in the middle does not look like a change.
 * @author MathAid
 */

export { checkZone, writeZone } from './zone.ts';
export { CODE_FOLDER, DATA_FOLDER } from './zone.const.ts';
export { EditedZoneError } from './zone.error.ts';
export type { IZoneOptions } from './zone.types.ts';
