/**
 * @fileoverview
 * @summary Finds the code files that a package has only as data.
 * @description
 * Some packages have scripts and templates that they never run. They read the text, and write it
 * into a site or into a project. `deno publish` does not know the difference, and changes the
 * imports in every file with the name of a code file:
 *
 * ```text
 *   templates/vue/vite.config.ts          import { defineConfig } from 'vite'
 *          |
 *          +--> npm    the same file
 *          +--> JSR    import { defineConfig } from './vite'      which is wrong (B-021)
 * ```
 *
 * So the package on JSR has these files with one more ending, `vite.config.ts.txt`, which Deno
 * leaves as it is. The functions of this module read both forms:
 *
 * | Function       | Use                                                          |
 * | -------------- | ------------------------------------------------------------ |
 * | `dataFilePath` | You know the path of the file, and need the one on the disk  |
 * | `dataFileName` | You read the names of a folder, and need the ones for output |
 * @author MathAid
 */

export { DATA_ENDING } from './data-file.const.ts';
export { dataFilePath } from './data-file.io.ts';
export { dataFileName } from './data-file.utils.ts';
