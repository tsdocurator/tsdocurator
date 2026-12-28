/**
 * @fileoverview
 * @summary The `@tsdocurator/core/linker` entry point: the linker and the lint rules.
 * @description
 * This barrel exports {@linkcode linkModel}, which makes the linked documentation model of
 * a workspace, and {@linkcode lintModel}, which checks it.
 * @example
 * Link and lint
 * ```ts
 * import { linkModel, lintModel } from '@tsdocurator/core/linker';
 *
 * const model = linkModel(input);
 * const problems = [...model.diagnostics, ...lintModel(model)];
 * ```
 * @author MathAid
 */

export { linkModel, type ILinkInput } from './link/index.ts';
export { lintModel } from './lint/index.ts';
export { resolveReference, type IResolvedReference } from './resolve/index.ts';
