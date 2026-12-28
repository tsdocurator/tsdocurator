/**
 * @fileoverview
 * @summary The types of the front matter.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TJsonValue } from '@tsdocurator/core/model';

/**
 * @summary A Markdown file, split into its front matter and its body.
 * @public
 */
export interface IFrontMatter {
  /** The values of the front matter, or an empty object. */
  readonly meta: Readonly<Record<string, TJsonValue>>;
  /** The text after the front matter. */
  readonly body: string;
  /** The line of the file where the body starts, from 1. */
  readonly bodyLine: number;
  /** The problem of the front matter, when its YAML is not valid or is not a map. */
  readonly problem?: string;
}
