/**
 * @fileoverview
 * @summary The icon map of the default theme, and the icon files of a site.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, resolve } from 'node:path';

import { DEFAULT_ICON_SOURCE, DEFAULT_ICONS, PROJECT_ICON_SOURCE } from './icons.const.ts';
import { IconError } from './icons.error.ts';
import { defaultIconFolder, readIconFile, readIconLicense } from './icons.io.ts';
import type { IBuiltIcons, IIconEntry, IIconOptions } from './icons.types.ts';

/**
 * @summary Makes the icon files of a site from the default set and the options.
 *
 * @description
 * The function reads one SVG file for each name of {@linkcode DEFAULT_ICONS}. The file comes from
 * `iconOverrides` for a single name, from the `icons` folder, or from `@jetbrains/icons`. The
 * function writes each file as `assets/icons/<name>.svg`, and the map as `assets/icons/map.json`.
 * `assets/css/icons.css` gives each name its class. While any name uses the default set, the result
 * also has the license of that set, because Apache-2.0 requires a copy with the files.
 *
 * @example
 * Example 1: The default set
 * ```ts
 * buildIcons().defaultNames.length > 0; // true: the build warns and the site shows the notice
 * ```
 *
 * @example
 * Example 2: A project set with one icon from another file
 * ```ts
 * buildIcons({ icons: 'design/icons', iconOverrides: { class: 'design/class-alt.svg' } });
 * ```
 *
 * @param {IIconOptions} [options] The icon options. Relative paths resolve from the current folder.
 * @returns {IBuiltIcons} The files, the map and the default names.
 *
 * @throws {IconError} When an override names an unknown icon, or an SVG file is missing or is not SVG.
 *
 * @public
 */
export function buildIcons(options: IIconOptions = {}): IBuiltIcons {
  const overrides = options.iconOverrides ?? {};
  for (const name of Object.keys(overrides)) {
    if (!Object.hasOwn(DEFAULT_ICONS, name)) {
      throw new IconError(
        'unknown-icon',
        name,
        `The icon "${name}" in iconOverrides is not an icon name of the site.`,
      );
    }
  }
  const folder = defaultIconFolder();
  const files = new Map<string, string>();
  const map: Record<string, IIconEntry> = {};
  const defaultNames: string[] = [];
  let css =
    '/* Made by tsdocurator: one class for each icon name. The files are in ../icons/. */\n';
  for (const [name, icon] of Object.entries(DEFAULT_ICONS)) {
    // `Object.hasOwn`, because a plain object inherits `constructor`, which is also an icon name.
    const override = Object.hasOwn(overrides, name) ? overrides[name] : undefined;
    const path =
      override !== undefined
        ? resolve(override)
        : options.icons !== undefined
          ? resolve(options.icons, `${name}.svg`)
          : join(folder, `${icon}.svg`);
    const svg = readIconFile(path);
    if (svg === undefined) {
      throw new IconError(
        'missing-file',
        name,
        `The SVG file of the icon "${name}" is missing: ${path}`,
      );
    }
    if (!/<svg[\s>]/.test(svg)) {
      throw new IconError(
        'not-svg',
        name,
        `The file of the icon "${name}" is not an SVG file: ${path}`,
      );
    }
    const fromDefault = override === undefined && options.icons === undefined;
    files.set(`assets/icons/${name}.svg`, svg);
    map[name] = fromDefault
      ? { file: `${name}.svg`, source: DEFAULT_ICON_SOURCE, icon }
      : { file: `${name}.svg`, source: PROJECT_ICON_SOURCE };
    if (fromDefault) {
      defaultNames.push(name);
    }
    css += `.tdc-i-${name}{--tdc-icon:url("../icons/${name}.svg")}\n`;
  }
  files.set('assets/icons/map.json', `${JSON.stringify(map, null, 2)}\n`);
  files.set('assets/css/icons.css', css);
  if (defaultNames.length > 0) {
    files.set('assets/icons/LICENSE-jetbrains-icons.txt', readIconLicense(folder));
  }
  return { files, map, defaultNames };
}
