/**
 * @fileoverview
 * @summary The templates of the framework projects, and the first copy that each project keeps.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';
import { APP_FILE } from '@tsdocurator/workspace';
import { FACTS, FRAMEWORKS, HOSTING } from './template.const.ts';
import { AppRecordError } from './template.error.ts';
import { readLayer, readRecordText } from './template.io.ts';
import type { IAppRecord, ITemplateValues, TFramework } from './template.types.ts';
import { titleIn } from './template.utils.ts';

/**
 * @summary Makes the files of a template, with the values of a project.
 *
 * @example
 * Example 1: The files of a Vue project
 * ```ts
 * const files = templateFiles('vue', { title: 'Queues', name: 'docs-app', root: '..' });
 * files.get('src/App.vue');
 * ```
 *
 * @example
 * Example 2: The values are in the text
 * ```ts
 * templateFiles('react', values).get('package.json')?.includes('"name": "docs-app"'); // true
 * ```
 *
 * @param {TFramework} framework The framework.
 * @param {ITemplateValues} values The values.
 * @returns {Map<string, string>} The text of each file, by path, in the order of the paths.
 *
 * @internal
 */
export function templateFiles(framework: TFramework, values: ITemplateValues): Map<string, string> {
  const { layers, ...facts } = FACTS[framework];
  const sources = new Map<string, string>();
  for (const layer of layers) {
    for (const [path, text] of readLayer(layer)) {
      sources.set(path, text);
    }
  }
  const known: Readonly<Record<string, string>> = {
    name: values.name,
    // The path is a word of a command in package.json.
    root: /\s/.test(values.root) ? `\\"${values.root}\\"` : values.root,
    ...facts,
    hosting: sources.get(HOSTING)?.trimEnd() ?? '',
  };
  sources.delete(HOSTING);
  const files = new Map<string, string>();
  for (const [path, text] of sources) {
    files.set(
      // npm leaves a .gitignore out of a package, so the template has another name for it.
      path.replace(/^_gitignore$/, '.gitignore'),
      text.replace(/\{\{(\w+)\}\}/g, (all, name: string) =>
        name === 'title' ? titleIn(path, values.title) : (known[name] ?? all),
      ),
    );
  }
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * @summary Reads what a project keeps about its template.
 *
 * @example
 * Example 1: The framework of a project
 * ```ts
 * readAppRecord('/repo/docs-app').framework; // 'vue'
 * ```
 *
 * @example
 * Example 2: A folder that is no project
 * ```ts
 * readAppRecord('/repo'); // throws
 * ```
 *
 * @param {string} app The folder of the project.
 * @returns {IAppRecord} The record.
 *
 * @throws {AppRecordError} When the file is not there, or when it does not have the format.
 *
 * @internal
 */
export function readAppRecord(app: string): IAppRecord {
  const file = join(app, APP_FILE);
  let record: Partial<IAppRecord> | null;
  try {
    record = JSON.parse(readRecordText(file)) as Partial<IAppRecord> | null;
  } catch (error) {
    throw new AppRecordError(file, `cannot be read: ${(error as Error).message}`, { cause: error });
  }
  const { framework, values, files } = record ?? {};
  const isText = (value: unknown): boolean => typeof value === 'string';
  if (
    !FRAMEWORKS.some((each) => each === framework) ||
    ![values?.title, values?.name, values?.root].every(isText) ||
    typeof files !== 'object' ||
    files === null ||
    !Object.values(files).every(isText)
  ) {
    throw new AppRecordError(
      file,
      'does not have the format of a framework project. Get it back from git.',
    );
  }
  return record as IAppRecord;
}
