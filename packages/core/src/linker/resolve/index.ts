/**
 * @fileoverview
 * @summary Resolves a reference such as `@fx/lib!Queue#peek` against a linked model: for `{@link}` tags in resources, which have no TypeScript program.
 * @description
 * The linker resolves the references of doc comments while it builds the model. A resource
 * (a Markdown file) is read after that, so its references go through this function, with
 * the same rules as the linker uses when the checker does not help:
 *
 * ```text
 *   "@fx/lib!Queue#peek"   module "@fx/lib", its export Queue, the member peek
 *   "@fx/lib!"             the module "@fx/lib"
 *   "Queue.peek"           the unique top-level Queue of the workspace, its member peek
 *   "https://example.com"  a web address
 * ```
 *
 * @example
 * Resolve a reference of a README
 * ```ts
 * resolveReference(model, 'Queue#peek').target; // { ref: '@fx/lib:Queue#peek' }
 * ```
 * @author MathAid
 */

export { resolveReference } from './resolve.ts';
export type { IResolvedReference } from './resolve.types.ts';
