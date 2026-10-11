/**
 * @fileoverview
 * @summary The main entry point of `@altjsdoc/core`.
 * @description
 * In milestone M0 this entry point exports only the plugin interface. The model, the
 * comment tree and the extractor come in milestones M1 to M4 (`docs/MILESTONES.md`).
 * @example
 * Import from the main entry point
 * ```ts
 * import { definePlugin } from '@altjsdoc/core';
 * ```
 * @author MathAid
 */

export * from './plugin/index.ts';
