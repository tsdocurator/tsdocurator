/**
 * @fileoverview
 * @summary Merges two changes of the same file: the change of the user, and the change of the template.
 * @description
 * Both functions know the text from before the two changes, so they can tell who changed what:
 *
 * ```text
 *              +--> ours     the file of the user --+
 *   base ------+                                    +--> the result
 *              +--> theirs   the new template ------+
 * ```
 *
 * | The user  | The template | The result                                                         |
 * | --------- | ------------ | ------------------------------------------------------------------ |
 * | no change | a change     | the change of the template                                         |
 * | a change  | no change    | the change of the user                                             |
 * | a change  | the same one | the change                                                         |
 * | a change  | another one  | a conflict. {@linkcode mergeLines} keeps both, with the marks of git. {@linkcode mergeJson} keeps the value of the user, because a JSON file with marks is broken. |
 *
 * @example
 * Two changes at different places
 * ```ts
 * mergeLines('a\nb\nc', 'A\nb\nc', 'a\nb\nC').text; // 'A\nb\nC'
 * ```
 * @author MathAid
 */

export {
  CONFLICT_MARKS,
  mergeJson,
  mergeLines,
  type IJsonConflict,
  type IMergedJson,
  type IMergedLines,
} from './merge.ts';
