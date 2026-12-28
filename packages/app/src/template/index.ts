/**
 * @fileoverview
 * @summary The templates of the framework projects, and the first copy that each project keeps.
 * @description
 * The files of a template come from two or three folders. The last folder that has a file wins:
 *
 * ```text
 *   templates/shared/     README.md, src/style.css ...       every framework
 *   templates/vite/       index.html, tsconfig.json ...      the frameworks on Vite
 *   templates/<name>/     package.json, src/main.ts ...      one framework
 * ```
 *
 * `_hosting.md` is not a file of the project. It is the part of the README about servers.
 *
 * `{{title}}` and the other names in double braces get their values. `.tsdocurator/app.json` keeps
 * the values and the text of every file, because an update of the template needs them to find the
 * changes of the user (`upgrade.ts`).
 * @author MathAid
 */

export { AppRecordError } from './template.error.ts';
export { appRecordText } from './template.utils.ts';
export { FRAMEWORKS } from './template.const.ts';
export { readAppRecord, templateFiles } from './template.ts';
export type { IAppRecord, ITemplateValues, TFramework } from './template.types.ts';
