/**
 * @fileoverview
 * @summary Brings the changes of a newer template into a framework project, and keeps the changes of the user (R-38).
 * @description
 * The project keeps the first copy of its template in `.tsdocurator/app.json`. So each file has
 * three texts, and the function can tell who changed what:
 *
 * ```text
 *   .tsdocurator/app.json   the template before    --+
 *   the file                what the user has        +--> merge.ts --> the file
 *   templates/              the template of today  --+
 * ```
 *
 * | The user            | The template     | The project gets                                    |
 * | ------------------- | ---------------- | --------------------------------------------------- |
 * | did not change it   | changed it       | the new text (`updated`)                            |
 * | changed it          | changed it       | both changes (`merged`), or a `conflict`            |
 * | removed it          | changed it       | nothing: the file stays away (`kept`)               |
 * | did not change it   | removed it       | nothing: the file goes away (`removed`)             |
 * | changed it          | removed it       | the file stays (`kept`)                             |
 * | has no such file    | has a new file   | the new file (`added`)                              |
 *
 * The generated zone is not a part of the template. `writeZone` writes it.
 * @author MathAid
 */

export { hasNewTemplate, upgradeApp } from './upgrade.ts';
export type { IUpgradedFile } from './upgrade.types.ts';
