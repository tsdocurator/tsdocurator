/**
 * @fileoverview
 * @summary The constants of the icons.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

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
export const DEFAULT_ICONS: Readonly<Record<string, string>> = Object.freeze({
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
  /** The text is in the clipboard. */
  copied: 'checkmark',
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
});
