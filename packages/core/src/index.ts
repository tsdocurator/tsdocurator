/**
 * @fileoverview
 * @summary The main entry point of `@tsdocurator/core`.
 * @description
 * This entry point exports the comment tree (milestone M1), the model types and the
 * extractor (milestone M2), and the plugin interface.
 * @example
 * Import from the main entry point
 * ```ts
 * import { definePlugin } from '@tsdocurator/core';
 * ```
 * @author MathAid
 */

export * from './doctree/index.ts';
export * from './extractor/index.ts';
export * from './linker/index.ts';
export type * from './model/index.ts';
export * from './plugin/index.ts';
