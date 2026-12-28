/**
 * @fileoverview
 * @summary The error of a new framework project.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary A folder that has files, so a new framework project cannot go there.
 *
 * @description
 * {@linkcode createApp} throws it before it writes the first file. So a wrong path never replaces
 * the work of the user. `folder` is the full path.
 *
 * @example
 * Example 1: Ask for another folder
 * ```ts
 * try {
 *   createApp({ app: 'docs-app', root: '.', framework: 'vue', title: 'Queues' });
 * } catch (error) {
 *   if (error instanceof AppFolderError) console.error(error.message);
 *   else throw error;
 * }
 * ```
 *
 * @example
 * Example 2: The path of the folder
 * ```ts
 * error instanceof AppFolderError && error.folder; // /repo/docs-app
 * ```
 *
 * @public
 */
export class AppFolderError extends Error {
  /** The name of the class: `AppFolderError`. */
  override readonly name = 'AppFolderError';

  /** The full path of the folder. */
  readonly folder: string;

  /**
   * @summary Makes the error.
   * @param {string} folder The full path of the folder.
   */
  constructor(folder: string) {
    super(`The folder ${folder} has files. Name a folder that is empty, or not there yet.`);
    this.folder = folder;
  }
}
