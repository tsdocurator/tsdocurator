/**
 * @fileoverview
 * @summary The types of the references.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IReference } from '../doctree.types.ts';

/**
 * @summary The result of {@linkcode parseReference}.
 * @description
 * `reference` is set when the text is a valid reference. `problem` explains why it is not.
 * @public
 */
export interface IReferenceResult {
  /** The reference, when the text is valid. */
  readonly reference?: IReference;
  /** Why the text is not a valid reference. */
  readonly problem?: string;
}

/**
 * @summary The parts of a reference, before the parser adds its syntax, text and range.
 * @description The same members as {@linkcode IReference}, with no `syntax`, `text` or `range`.
 */
export type TReferenceParts = Omit<IReference, 'syntax' | 'text' | 'range'>;

/**
 * @summary The parts of the content of a link tag: the target and the optional label.
 * @description `targetStart` is the offset of the target in the content.
 * @public
 */
export interface ILinkContent {
  /** The reference text, with no white space before or after it. */
  readonly target: string;
  /** The offset of the target in the content. */
  readonly targetStart: number;
  /** The text after the target, when there is one. */
  readonly label?: string;
}
