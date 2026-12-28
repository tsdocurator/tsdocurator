/**
 * @fileoverview
 * @summary The types of the examples of a page.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ITocEntry } from '../layout/layout.types.ts';

/**
 * @summary The "Examples" section of a page: its HTML, and its entry of "On this page".
 * @internal
 */
export interface IExamplesSection {
  /** The HTML of the examples, with no heading. */
  readonly html: string;
  /** The entry of the contents, with the files or the examples under it. */
  readonly toc: ITocEntry;
}
