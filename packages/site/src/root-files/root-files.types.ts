/**
 * @fileoverview
 * @summary The types of the files of the output root.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IBuiltTheme } from '@tsdocurator/theme';

/**
 * @summary The fonts of a theme: in its style sheet, or behind a link to another server.
 */
export type TThemeFonts = Pick<IBuiltTheme, 'fontsHref' | 'hasFonts'>;
