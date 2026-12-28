/**
 * @fileoverview
 * @summary Extracts one project: load its TypeScript, make its program, check it, read it.
 * @description
 * {@linkcode extractProject} runs steps 2 to 4 of the pipeline for one project and always
 * returns an {@linkcode IProjectExtraction}. A project that cannot load TypeScript or that
 * has compile errors gets the status `failed` with its problems, so one bad project does
 * not stop the others (A-03 in `docs/ASSUMPTIONS.md`).
 *
 * ```text
 *   request --loadTypeScript--> ts --createProjectProgram--> program + errors
 *                                                              |
 *                                    errors? --yes--> { status: 'failed', diagnostics }
 *                                              no --> extractProgram --> { status: 'documented', ... }
 * ```
 *
 * A request is plain data, so a worker can get it in a message (see `extractProjects`).
 *
 * @example
 * Extract one project
 * ```ts
 * const extraction = extractProject({ config: 'packages/core/tsconfig.json' });
 * extraction.status; // 'documented'
 * ```
 * @author MathAid
 */

export { extractProject } from './extract-project.ts';
export type { IProjectRequest } from './extract-project.types.ts';
