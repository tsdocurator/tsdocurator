/**
 * @fileoverview
 * @summary The modules of a project as a reader sees them: the tree, the name of each module, and the way to it.
 * @description
 * The package bar, the module pages, the drawer of small screens and the search use the same
 * tree and the same names:
 *
 * ```text
 *   a project with entry points          a project with none, such as an application
 *   .                src/index.ts        src/routes      src/routes/index.ts
 *   +-- device       src/device/...      +-- home.ts     src/routes/home.ts
 *   +-- storage      src/storage/...     src/services    a folder with no barrel
 *       +-- keys     src/storage/keys    +-- greeter.ts  src/services/greeter.ts
 *   collections      an entry point
 * ```
 *
 * The name of a barrel is its folder, because the file is always `index`.
 * @author MathAid
 */

import type { IModuleRecord, IProjectModel, IViewNode, TModuleId } from '@tsdocurator/core/model';

/**
 * @summary The end of the path of an index file.
 * @type {RegExp}
 */
const INDEX_FILE = /(?:^|\/)index\.[cm]?[jt]sx?$/;

/**
 * @summary Returns the folder of a module, relative to its project.
 * @param {IModuleRecord} record The module.
 * @param {string} project The name of the project.
 * @returns {string} The folder, for example `src/device`, or `''` for the folder of the project.
 */
function folderOf(record: IModuleRecord, project: string): string {
  if (record.file === undefined) {
    return record.id.slice(project.length + 1).replace(/\/$/, '');
  }
  return record.file.includes('/') ? record.file.slice(0, record.file.lastIndexOf('/')) : '';
}

/**
 * @summary Returns the name of a module on its own page and in the search.
 *
 * @example
 * Example 1: A barrel
 * ```ts
 * moduleTitle(project, '@fx/lib/src/device/index.ts'); // 'src/device'
 * ```
 *
 * @example
 * Example 2: An entry point
 * ```ts
 * moduleTitle(project, '@fx/lib/collections'); // '@fx/lib/collections'
 * ```
 *
 * @param {IProjectModel} project The project.
 * @param {TModuleId} id The id of the module.
 * @returns {string} The import path of an entry point, the folder of a barrel, or the path of a file.
 *
 * @internal
 */
export function moduleTitle(project: IProjectModel, id: TModuleId): string {
  const record = project.tree?.modules[id];
  if (record === undefined) {
    return id;
  }
  if (record.importPath !== undefined) {
    return record.importPath;
  }
  const folder = folderOf(record, project.info.name);
  const isFolder = record.file === undefined || INDEX_FILE.test(record.file);
  return (isFolder ? folder : '') || (record.file ?? record.name);
}

/**
 * @summary Returns the label of a module in the tree: short, because the reader sees the module above it.
 *
 * @example
 * Example 1: A barrel under the root entry point
 * ```ts
 * moduleLabel(project, device, root); // 'device'
 * ```
 *
 * @example
 * Example 2: The entry points
 * ```ts
 * moduleLabel(project, root);        // '.'
 * moduleLabel(project, collections); // 'collections'
 * ```
 *
 * @param {IProjectModel} project The project.
 * @param {IViewNode} node The node of the module.
 * @param {IViewNode} [above] The node above it, when there is one.
 * @returns {string} The subpath of an entry point, the name of a namespace, or the path from the folder of the module above.
 *
 * @internal
 */
export function moduleLabel(project: IProjectModel, node: IViewNode, above?: IViewNode): string {
  const { name } = project.info;
  const record = project.tree?.modules[node.module];
  if (node.namespace !== undefined) {
    return node.namespace;
  }
  if (record?.importPath !== undefined || record === undefined) {
    if (node.module === name) {
      return '.';
    }
    return node.module.startsWith(`${name}/`) ? node.module.slice(name.length + 1) : node.module;
  }
  const title = moduleTitle(project, node.module);
  const parent = above === undefined ? undefined : project.tree?.modules[above.module];
  const folder = parent === undefined ? '' : folderOf(parent, name);
  if (folder === '') {
    return title;
  }
  // A barrel in the folder of the module above it has no folder of its own.
  return title === folder
    ? record.name
    : title.startsWith(`${folder}/`)
      ? title.slice(folder.length + 1)
      : title;
}

/**
 * @summary Keeps the nodes of the Files view that lead to a module with something to show, and gives a barrel the place of its folder.
 * @param {IProjectModel} project The project.
 * @param {readonly IViewNode[]} nodes The nodes.
 * @returns {IViewNode[]} The nodes.
 */
function fileNodes(project: IProjectModel, nodes: readonly IViewNode[]): IViewNode[] {
  return nodes.flatMap((node): IViewNode[] => {
    const record = project.tree?.modules[node.module];
    if (record === undefined) {
      return [];
    }
    if (record.kind !== 'directory') {
      return record.exports.length > 0 || record.doc !== undefined ? [node] : [];
    }
    const children = fileNodes(project, node.children);
    // The barrel of a folder under this one is in the list too, so the folder must be the same.
    const folder = folderOf(record, project.info.name);
    const index = children.find((child) => {
      const own = project.tree?.modules[child.module];
      return (
        INDEX_FILE.test(own?.file ?? '') &&
        own !== undefined &&
        folderOf(own, project.info.name) === folder
      );
    });
    if (index !== undefined) {
      return [{ module: index.module, children: children.filter((child) => child !== index) }];
    }
    return children.length === 0 ? [] : [{ module: node.module, children }];
  });
}

/**
 * @summary Returns the modules of a project as a tree: from its entry points, or from its folders when it has none.
 *
 * @description
 * A library has entry points, and a user sees only what they reach. An application has none,
 * so its tree is its source folders. A folder at the top that has only one folder in it, such
 * as `src`, does not show.
 *
 * @example
 * Example 1: The entry points of a library
 * ```ts
 * moduleTree(library).map((node) => node.module); // ['@fx/lib', '@fx/lib/collections']
 * ```
 *
 * @example
 * Example 2: The folders of an application
 * ```ts
 * moduleTree(app).map((node) => moduleLabel(app, node)); // ['src/routes', 'src/services']
 * ```
 *
 * @param {IProjectModel} project The project.
 * @returns {readonly IViewNode[]} The nodes at the top. An empty list for a project with no tree.
 *
 * @internal
 */
export function moduleTree(project: IProjectModel): readonly IViewNode[] {
  const { tree } = project;
  if (tree === undefined || tree.imports.length > 0 || project.info.role === 'library') {
    return tree?.imports ?? [];
  }
  let nodes = fileNodes(project, tree.files.children);
  for (
    let [only] = nodes;
    nodes.length === 1 && only !== undefined && tree.modules[only.module]?.kind === 'directory';
    [only] = nodes
  ) {
    nodes = [...only.children];
  }
  return nodes;
}

/**
 * @summary Returns the nodes from the top of a tree to a module.
 *
 * @example
 * Example 1: A barrel in a barrel
 * ```ts
 * moduleTrail(moduleTree(project), '@fx/lib/src/storage/keys/index.ts').length; // 3
 * ```
 *
 * @example
 * Example 2: A module that the tree does not have
 * ```ts
 * moduleTrail(moduleTree(project), '@fx/lib/src/secret.ts'); // []
 * ```
 *
 * @param {readonly IViewNode[]} nodes The nodes at the top.
 * @param {TModuleId | undefined} id The id of the module.
 * @returns {IViewNode[]} The nodes, with the module at the end, or an empty list.
 *
 * @internal
 */
export function moduleTrail(nodes: readonly IViewNode[], id: TModuleId | undefined): IViewNode[] {
  for (const node of nodes) {
    if (node.module === id) {
      return [node];
    }
    const rest = moduleTrail(node.children, id);
    if (rest.length > 0) {
      return [node, ...rest];
    }
  }
  return [];
}

/**
 * @summary Returns the ids of every module of a tree: the ones at the top first, then the ones under them.
 *
 * @example
 * Example 1: Count the modules
 * ```ts
 * moduleIds(moduleTree(project)).length;
 * ```
 *
 * @example
 * Example 2: The entry points come first
 * ```ts
 * moduleIds(moduleTree(library))[0]; // '@fx/lib'
 * ```
 *
 * @param {readonly IViewNode[]} nodes The nodes at the top.
 * @returns {TModuleId[]} The ids.
 *
 * @internal
 */
export function moduleIds(nodes: readonly IViewNode[]): TModuleId[] {
  return [
    ...nodes.map((node) => node.module),
    ...nodes.flatMap((node) => moduleIds(node.children)),
  ];
}
