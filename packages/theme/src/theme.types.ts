/**
 * @fileoverview
 * @summary The types of the theme.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IAccent } from './appearance/appearance.types.ts';
import type { IIconOptions } from './icons/icons.types.ts';
import type { ITokenSet } from './webkrnl/index.ts';

/**
 * @summary The options of {@linkcode buildTheme}.
 * @public
 */
export interface IThemeOptions extends IIconOptions {
  /** The token set. Default: the token set of the deck. */
  readonly tokens?: ITokenSet;
  /** The URL of a font style sheet, or `false` for no fonts of the theme (system fonts or local faces in the CSS). Default: the site serves the faces of the deck itself. */
  readonly fonts?: string | false;
  /** Extra CSS to add after the theme, with no layer, so it wins over the theme. */
  readonly css?: string;
  /** The runtime set of accents that a reader can pick. Default: {@linkcode DEFAULT_ACCENTS}. */
  readonly accents?: Readonly<Record<string, IAccent>>;
}

/**
 * @summary The design-system files of a site.
 * @public
 */
export interface IBuiltTheme {
  /** The files, by path in the folder of the version. */
  readonly files: ReadonlyMap<string, string>;
  /** The font files to copy: by path in the folder of the version, the file on this computer. Empty when `fonts` is a URL or `false`. */
  readonly copies: ReadonlyMap<string, string>;
  /** `true` when the style sheet has the faces of the deck, so the pages need no font link. */
  readonly hasFonts: boolean;
  /** The URL of the font style sheet, or `undefined` for none. */
  readonly fontsHref?: string;
  /** `true` while any icon comes from `@jetbrains/icons`: pages show the icon notice. */
  readonly iconNotice: boolean;
  /** The warnings that the build prints. */
  readonly warnings: readonly string[];
  /** The runtime set of accents, for the Appearance panel. */
  readonly accents: Readonly<Record<string, IAccent>>;
}
