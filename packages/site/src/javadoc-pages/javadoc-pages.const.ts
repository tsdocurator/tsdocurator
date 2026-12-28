/**
 * @fileoverview
 * @summary The constants of the pages of a package that Javadoc has too.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { TUseKind } from '../relations/relations.types.ts';

/**
 * @summary The sections of a "Use" page, in order: the kind of use and the message key of its title.
 * @type {ReadonlyArray<[TUseKind, string]>}
 */
export const USE_SECTIONS: ReadonlyArray<readonly [kind: TUseKind, title: string]> = Object.freeze<
  Array<readonly [kind: TUseKind, title: string]>
>([
  ['heritage', 'use.heritage'],
  ['parameter', 'use.parameter'],
  ['return', 'use.return'],
  ['member', 'use.member'],
  ['definition', 'use.definition'],
]);
