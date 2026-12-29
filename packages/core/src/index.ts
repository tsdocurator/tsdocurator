/**
 * @fileoverview
 * @summary The main entry point of `@tsdocurator/core`.
 * @description
 * This entry point exports the comment tree, the model types, the extractor and the plugin
 * interface.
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
export * from './model/index.ts';
export * from './plugin/index.ts';
