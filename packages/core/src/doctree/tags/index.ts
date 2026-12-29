/**
 * @fileoverview
 * @summary The standard tag definitions and the tag registry.
 * @description
 * This file lists the tags that tsdocurator knows with no configuration. The Javadoc tags are first
 * (P-030). Then come the JSDoc and TSDoc tags that existing code uses, and the tags of tsdocurator.
 * The file also has {@linkcode TagRegistry}, the table of tags for the parser.
 *
 * ```text
 *   STANDARD_TAGS --+
 *   tsdoc.json -----+--> TagRegistry --> parser: get('return') --> { canonical: 'returns' }
 *   tag plugins ----+
 * ```
 *
 * The case of a name has no effect, as in TSDoc. A later definition of the same name replaces an
 * earlier one, so a plugin can change a standard tag. A `tsdoc.json` file cannot: see
 * {@linkcode createTagRegistry}.
 *
 * @example
 * Make a registry with one more tag
 * ```ts
 * const registry = new TagRegistry();
 * registry.define({ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] });
 * registry.get('ROUTE')?.name; // 'route'
 * ```
 *
 * @see {@link https://docs.oracle.com/en/java/javase/21/docs/specs/javadoc/doc-comment-spec.html Javadoc tags}
 * @see {@link https://jsdoc.app/ JSDoc tags}
 * @see {@link https://tsdoc.org/ TSDoc tags}
 * @author MathAid
 */

export { STANDARD_TAGS } from './tags.const.ts';
export { TagRegistry } from './tags.ts';
export { validateTagDefinition } from './tags.schema.ts';
