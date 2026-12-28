/**
 * @fileoverview
 * @summary The types of the templates.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { FACTS } from './template.const.ts';

/**
 * @summary What differs in the shared files, by framework.
 */
export interface IFrameworkFacts {
  /** The extension of `src/main`. */
  readonly entry: string;
  /** The file with the parts of a page. */
  readonly shell: string;
  /** The file, or the folder, with the document of a page. */
  readonly document: string;
  /** The program that builds the project. */
  readonly bundler: string;
  /** The folders of the template. The last one wins. */
  readonly layers: readonly string[];
}

/**
 * @summary A framework that has a template.
 * @public
 */
export type TFramework = keyof typeof FACTS;

/**
 * @summary The values that a user gave a project when they made it.
 * @internal
 */
export interface ITemplateValues {
  /** The title of the docs. */
  readonly title: string;
  /** The name in `package.json`. */
  readonly name: string;
  /** The path from the project to the workspace, with `/` separators. */
  readonly root: string;
}

/**
 * @summary What a project keeps about its template: the content of `.tsdocurator/app.json`.
 * @internal
 */
export interface IAppRecord {
  /** The framework. */
  readonly framework: TFramework;
  /** The values. */
  readonly values: ITemplateValues;
  /** The text of each file of the template, by path, as the project got it. */
  readonly files: Readonly<Record<string, string>>;
}
