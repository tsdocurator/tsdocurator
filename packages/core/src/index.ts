/**
 * @fileoverview
 * @summary The main entry point of `@altjsdoc/core`.
 * @description
 * This entry point exports the comment tree (milestone M1) and the plugin interface. The
 * model and the extractor come in milestones M2 to M4 (`docs/MILESTONES.md`).
 * @example
 * Import from the main entry point
 * ```ts
 * import { definePlugin } from '@altjsdoc/core';
 * ```
 * @author MathAid
 */

export * from './doctree/index.ts';
export * from './plugin/index.ts';
