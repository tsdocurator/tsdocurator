/**
 * @fileoverview
 * @summary The icon map of the default theme, and the icon files of a site.
 * @description
 * Every icon of a site has a name, such as `class`, `static` or `search`, and its own file,
 * `assets/icons/<name>.svg`. The file `assets/icons/map.json` lists every name with its file
 * and its `source`. P-029 lets users change icons in three ways:
 *
 * | Way                            | What changes                                                |
 * | ------------------------------ | ----------------------------------------------------------- |
 * | `icons` option (whole set)     | every name reads `<folder>/<name>.svg`, source `project`    |
 * | `iconOverrides` option         | one name reads the given SVG file, source `project`         |
 * | edit the generated site        | replace `<name>.svg` and set its `source` in `map.json`     |
 *
 * The default set is `@jetbrains/icons`, with no fallback set (R-25). The kinds and the
 * modifiers use the icons of the symbol legend of the design deck. The deck draws its UI
 * icons by hand, so the UI names use the nearest icons of the same set.
 *
 * Pages show an icon as `<span class="tdc-icon tdc-i-<name>">`. The CSS paints the file as
 * a mask in the text color, so an icon follows the theme.
 *
 * @example
 * Make the icon files of a site
 * ```ts
 * const icons = buildIcons({ iconOverrides: { class: 'brand/class.svg' } });
 * icons.files.get('assets/icons/map.json');
 * ```
 * @author MathAid
 */

export { buildIcons } from './icons.ts';
export { DEFAULT_ICON_SOURCE, DEFAULT_ICONS, PROJECT_ICON_SOURCE } from './icons.const.ts';
export { IconError } from './icons.error.ts';
export type { IBuiltIcons, IIconEntry, IIconOptions, TIconErrorCode } from './icons.types.ts';
