/**
 * @fileoverview
 * @summary The `@tsdocurator/core/model` entry point: the types of the extracted model.
 * @description
 * This barrel is the `javax.lang.model.element` of tsdocurator. It exports only types: the
 * symbols, signatures, decorators, modules and projects that the extractor makes.
 * @example
 * Type a function that reads an extraction
 * ```ts
 * import type { IProjectExtraction, ITypeData } from '@tsdocurator/core/model';
 *
 * function classes(extraction: IProjectExtraction): ITypeData[] {
 *   return Object.values(extraction.symbols).filter((symbol) => symbol.kind === 'class');
 * }
 * ```
 * @author MathAid
 */

export type * from './examples/index.ts';
export * from './linked/index.ts';
export * from './resources/index.ts';
export { MODIFIER, SEVERITY, SYMBOL_KIND } from './model.const.ts';
export type * from './model.types.ts';
export * from './workspace/index.ts';
