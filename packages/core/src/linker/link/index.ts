/**
 * @fileoverview
 * @summary The linker: turns the extractions and module trees of a workspace into one linked {@linkcode IDocModel}.
 * @description
 * {@linkcode linkModel} is step 6 of the pipeline (section 5 of `docs/ARCHITECTURE.md`).
 * It needs no compiler: the checker already resolved what it could during extraction.
 *
 * ```text
 *   1. references   page of each top-level symbol --> "@fx/lib:PriorityQueue"
 *                   members --> "@fx/lib:PriorityQueue#peek", static members --> "...Foo.create"
 *   2. symbols      provisional ids --> references, config paths --> workspace paths
 *   3. links        checker target? --> reference
 *                   else parse the text --> web address | import path | scope of the symbol
 *                   parameter list or overload number --> signature
 *   4. inheritDoc   {@inheritDoc}, or an override with no doc (the Javadoc rule)
 *   5. trees and diagnostics
 * ```
 *
 * A reference that nothing resolves is an `unresolved-link` diagnostic. The model keeps
 * the reference with no target.
 *
 * @example
 * Link a workspace
 * ```ts
 * const model = linkModel({ root, manager: workspace.manager, projects, diagnostics: workspace.diagnostics });
 * model.symbols['@fx/lib:PriorityQueue']?.page; // { module: '@fx/lib', name: 'PriorityQueue', reason: 'entry' }
 * ```
 * @author MathAid
 */

export { linkModel } from './link.ts';
export type { ILinkInput } from './link.types.ts';
