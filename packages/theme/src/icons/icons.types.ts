/**
 * @fileoverview
 * @summary The types of the icons.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary One entry of `assets/icons/map.json`.
 * @public
 */
export interface IIconEntry {
  /** The file of the icon, relative to `assets/icons/`. */
  readonly file: string;
  /** Where the icon comes from: `@jetbrains/icons` or `project`. */
  readonly source: string;
  /** The name of the icon in its source set, for a default icon. */
  readonly icon?: string;
}

/**
 * @summary The icon options of {@linkcode buildIcons}.
 * @public
 */
export interface IIconOptions {
  /** A folder with one `<name>.svg` file for every icon name. It replaces the whole set. */
  readonly icons?: string;
  /** SVG files that replace single icons, by icon name. */
  readonly iconOverrides?: Readonly<Record<string, string>>;
}

/**
 * @summary The icon files of a site, and what the build must tell the user.
 * @public
 */
export interface IBuiltIcons {
  /** The files, by path in the folder of the version: the SVG files, `map.json`, `icons.css` and the license of the default set. */
  readonly files: ReadonlyMap<string, string>;
  /** The map, by icon name. */
  readonly map: Readonly<Record<string, IIconEntry>>;
  /** The names that still use the default set. The IP notice shows while this list is not empty. */
  readonly defaultNames: readonly string[];
}

/**
 * @summary The problems that an `IconError` can have.
 * @description
 * `unknown-icon`: `iconOverrides` has a name that the site does not use. `missing-file`: there is no
 * file at the path. `not-svg`: the file has no `<svg>` element.
 * @public
 */
export type TIconErrorCode = 'unknown-icon' | 'missing-file' | 'not-svg';
