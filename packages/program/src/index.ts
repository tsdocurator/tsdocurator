/**
 * @fileoverview
 * @summary The `@tsdocurator/program` entry point: the TypeScript loader, the program, the extraction pool and the doctor.
 * @description
 * This package runs steps 2 to 4 of the pipeline for each project (section 5 of
 * `docs/ARCHITECTURE.md`). It loads the project's own TypeScript, makes one program for
 * each project, skips projects with compile errors, and extracts the others, in parallel
 * worker threads.
 *
 * | Export                | Use                                                 |
 * | --------------------- | --------------------------------------------------- |
 * | `extractProjects`     | Extract many projects, in parallel                  |
 * | `extractProject`      | Extract one project in the current thread           |
 * | `runDoctor`           | Check projects and explain each problem             |
 * | `loadTypeScript`      | Load the TypeScript of a project                    |
 * | `createProjectProgram`| Make the program of a project and collect errors    |
 * | `readProjectTags`     | The tags of the `tsdoc.json` of a project           |
 *
 * @example
 * Extract the projects of a workspace
 * ```ts
 * import { extractProjects } from '@tsdocurator/program';
 *
 * const results = await extractProjects([{ config: 'packages/core/tsconfig.json' }]);
 * ```
 * @author MathAid
 */

export { runDoctor, type TDoctorCode, type IDoctorFinding } from './doctor/index.ts';
export { extractProject, type IProjectRequest } from './extract-project/index.ts';
export {
  extractProjects,
  type IPoolOptions,
  type IWorkerReply,
  type IWorkerTask,
} from './pool/index.ts';
export { createProjectProgram } from './program.ts';
export type { IProjectProgram } from './program.types.ts';
export {
  findTsdocFile,
  readProjectTags,
  type IProjectTags,
  type IProjectTagsOptions,
} from './tsdoc/index.ts';
export {
  TypeScriptLoadError,
  loadTypeScript,
  type ILoadOptions,
  type ILoadedTypeScript,
  type TTypeScriptLoadErrorCode,
} from './typescript/index.ts';
