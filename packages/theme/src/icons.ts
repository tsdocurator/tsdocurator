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

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/**
 * @summary The source name of the default icons in `map.json`.
 * @type {string}
 * @public
 */
export const DEFAULT_ICON_SOURCE = '@jetbrains/icons';

/**
 * @summary The source name of icons that a project gives.
 * @type {string}
 * @public
 */
export const PROJECT_ICON_SOURCE = 'project';

/**
 * @summary The icon of each name in the default set: the name of a `@jetbrains/icons` file.
 *
 * @description
 * The map has three groups. The 24 symbol kinds and the 8 modifiers come from the symbol
 * legend of the design deck. The UI names (search, menu, appearance and others) use the
 * nearest icons of the same set, because the deck draws them by hand. Two names can use
 * the same file.
 *
 * @example
 * Example 1: The icon of a class
 * ```ts
 * DEFAULT_ICONS.class; // 'template'
 * ```
 *
 * @example
 * Example 2: All names of the default set
 * ```ts
 * Object.keys(DEFAULT_ICONS).length;
 * ```
 *
 * @type {Readonly<Record<string, string>>}
 * @public
 */
export const DEFAULT_ICONS: Readonly<Record<string, string>> = {
  /** A workspace package. */
  package: 'artifacts',
  /** A TypeScript module. */
  'module-ts': 'file-ts',
  /** A JavaScript module. */
  'module-js': 'file-js',
  /** A folder of modules. */
  directory: 'folder',
  /** A namespace. */
  namespace: 'curly-brackets',
  /** A class. */
  class: 'template',
  /** An interface. */
  interface: 'connected',
  /** A type alias. */
  'type-alias': 'similar',
  /** An enum. */
  enum: 'bars',
  /** A member of an enum. */
  'enum-member': 'pennant',
  /** A function. */
  function: 'code',
  /** A method. */
  method: 'entry',
  /** A generator function or method. */
  generator: 'update',
  /** A constructor. */
  constructor: 'magic-wand',
  /** A get or set accessor. */
  accessor: 'change',
  /** A field or property. */
  field: 'fields',
  /** A parameter. */
  parameter: 'parameters',
  /** A variable. */
  variable: 'tag',
  /** A type parameter. */
  'type-parameter': 'puzzle',
  /** A decorator. */
  decorator: 'sparkle',
  /** A keyword. */
  keyword: 'text',
  /** An array. */
  array: 'table',
  /** An object type. */
  object: 'treemap',
  /** A union type. */
  union: 'branches',
  /** The `private` modifier. */
  private: 'lock',
  /** The `protected` modifier. */
  protected: 'shield',
  /** The `public` modifier. */
  public: 'earth',
  /** The `static` modifier. */
  static: 'pin-filled',
  /** The `readonly` modifier. */
  readonly: 'eye',
  /** The `abstract` modifier. */
  abstract: 'asterisk',
  /** The `async` modifier. */
  async: 'hourglass',
  /** The `export` modifier. */
  exported: 'export',
  /** The list of packages. */
  packages: 'artifacts',
  /** The list of modules. */
  modules: 'folder',
  /** The overview of a module or a package. */
  overview: 'article',
  /** A resource: a Markdown document. */
  resource: 'file-text',
  /** The resources of the site, and guides and tutorials. */
  resources: 'learn',
  /** A section of a resource, in search results. */
  section: 'bookmark',
  /** A plan, a roadmap or milestones. */
  milestone: 'flag',
  /** A changelog. */
  changelog: 'history',
  /** Symbol search. */
  search: 'search',
  /** A filter field. */
  filter: 'filter',
  /** Opens the navigation drawer. */
  menu: 'menu',
  /** Closes a drawer, a sheet or a banner. */
  close: 'close',
  /** Goes back. */
  back: 'chevron-left',
  /** Opens a list to choose from. */
  choose: 'chevron-down',
  /** Folds a sidebar. */
  'sidebar-collapse': 'double-chevron-left',
  /** Unfolds a sidebar. */
  'sidebar-expand': 'double-chevron-right',
  /** "On this page". */
  contents: 'unsorted',
  /** A link that opens another site. */
  'external-link': 'new-window',
  /** A link to a section. */
  link: 'link',
  /** Copies text. */
  copy: 'copy',
  /** The language picker. */
  language: 'earth',
  /** The signed-in reader. */
  user: 'user',
  /** Signs out. */
  'log-out': 'exit',
  /** The playground. */
  playground: 'terminal',
  /** An example, and the examples of a module. */
  example: 'experiment',
  /** The section of examples of a module page. */
  examples: 'experiment',
  /** Runs an example. */
  run: 'run',
  /** Stops an example. */
  stop: 'stop',
  /** Edits the source of an example. */
  edit: 'pencil',
  /** Brings the source of an example back. */
  reset: 'undo',
  /** The news feed. */
  news: 'bell',
  /** The source repository. */
  repository: 'git',
  /** The community chat. */
  chat: 'comment',
  /** The video channel. */
  video: 'play',
  /** A feed of news items. */
  feed: 'bookmark',
  /** The Appearance panel. */
  appearance: 'settings',
  /** The text size setting. */
  'text-size': 'text',
  /** The accent setting. */
  accent: 'marker',
  /** The surfaces setting. */
  surfaces: 'stack',
  /** The color scheme setting. */
  'dark-mode': 'theme',
  /** The liquid glass setting. */
  'liquid-glass': 'drop',
  /** The high contrast setting. */
  'high-contrast': 'eye',
  /** The layout width setting. */
  'layout-width': 'fullscreen',
  /** The hierarchy trees. */
  hierarchy: 'build-chain',
  /** The A–Z index. */
  index: 'quick-guide',
  /** The deprecated list, and a deprecated symbol. */
  deprecated: 'warning',
  /** The "Use" page of a type. */
  uses: 'link',
  /** The version that added a symbol (`@since`). */
  since: 'history',
  /** A note. */
  info: 'info',
  /** A warning, for example a deprecated symbol. */
  warning: 'warning',
};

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
 * @summary Returns the folder of the installed `@jetbrains/icons` package.
 * @returns {string} The folder.
 */
function defaultIconFolder(): string {
  return dirname(createRequire(import.meta.url).resolve('@jetbrains/icons/package.json'));
}

/**
 * @summary Makes the icon files of a site from the default set and the options.
 *
 * @description
 * The function reads one SVG file for each name of {@linkcode DEFAULT_ICONS}: from the
 * `icons` folder when it is given, from `iconOverrides` for a single name, else from
 * `@jetbrains/icons`. It writes each file as `assets/icons/<name>.svg`, the map as
 * `assets/icons/map.json`, and `assets/css/icons.css`, which gives each name its class.
 * While any name uses the default set, it also writes the license of that set
 * (Apache-2.0 requires a copy with the files).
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
 * @throws {Error} When an override names an unknown icon, or an SVG file is missing or is not SVG.
 *
 * @public
 */
export function buildIcons(options: IIconOptions = {}): IBuiltIcons {
  const overrides = options.iconOverrides ?? {};
  for (const name of Object.keys(overrides)) {
    if (!Object.hasOwn(DEFAULT_ICONS, name)) {
      throw new Error(`The icon "${name}" in iconOverrides is not an icon name of the site.`);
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
    if (!existsSync(path)) {
      throw new Error(`The SVG file of the icon "${name}" is missing: ${path}`);
    }
    const svg = readFileSync(path, 'utf8');
    if (!/<svg[\s>]/.test(svg)) {
      throw new Error(`The file of the icon "${name}" is not an SVG file: ${path}`);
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
    files.set(
      'assets/icons/LICENSE-jetbrains-icons.txt',
      readFileSync(join(folder, 'LICENSE.txt'), 'utf8'),
    );
  }
  return { files, map, defaultNames };
}
