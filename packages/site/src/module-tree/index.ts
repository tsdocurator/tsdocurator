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

export { moduleIds, moduleLabel, moduleTitle, moduleTrail, moduleTree } from './module-tree.ts';
