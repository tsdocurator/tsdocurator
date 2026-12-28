/**
 * @fileoverview
 * @summary The types of the new framework project.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TFramework } from '../template/template.types.ts';

/**
 * @summary The options of {@linkcode createApp}.
 * @public
 */
export interface ICreateAppOptions {
  /** The folder of the new project. It must be empty, or not there. */
  readonly app: string;
  /** The root of the workspace that the docs come from. */
  readonly root: string;
  /** The framework. */
  readonly framework: TFramework;
  /** The title of the docs. */
  readonly title: string;
}
