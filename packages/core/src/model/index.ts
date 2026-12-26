/**
 * @fileoverview
 * @summary The `@altjsdoc/core/model` entry point: the types of the extracted model.
 * @description
 * This barrel is the `javax.lang.model.element` of altjsdoc. It exports only types: the
 * symbols, signatures, decorators, modules and projects that the extractor makes.
 * @example
 * Type a function that reads an extraction
 * ```ts
 * import type { IProjectExtraction, ITypeData } from '@altjsdoc/core/model';
 *
 * function classes(extraction: IProjectExtraction): ITypeData[] {
 *   return Object.values(extraction.symbols).filter((symbol) => symbol.kind === 'class');
 * }
 * ```
 * @author MathAid
 */

export type * from './examples.ts';
export type * from './linked.ts';
export type * from './resources.ts';
export type * from './types.ts';
export type * from './workspace.ts';
