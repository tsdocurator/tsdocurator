/**
 * @fileoverview
 * @summary The types of the fonts.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary An installed package with a font of the default theme.
 */
export interface IFontPackage {
  /** The name of the package. */
  readonly name: string;
  /** The family that the tokens name. A package with a variable font has another name in its style sheets. */
  readonly family: string;
  /** The style sheets of the package to use: one for each style. */
  readonly sheets: readonly string[];
  /** The weights of a variable font, for example `400 700`. Default: the weight in the style sheet. */
  readonly weights?: string;
}

/**
 * @summary The fonts of the default theme, for a site that serves them itself.
 */
export interface IBuiltFonts {
  /** One `@font-face` rule for each file. An address starts at the folder `assets/css`. */
  readonly css: string;
  /** The licenses, by path in the folder of the version. */
  readonly files: ReadonlyMap<string, string>;
  /** The font files: by path in the folder of the version, the file on this computer. */
  readonly copies: ReadonlyMap<string, string>;
}
