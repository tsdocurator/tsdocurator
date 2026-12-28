/**
 * @fileoverview
 * @summary The types of the reader of `tsdoc.json`.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IPlugin } from '../../plugin/plugin.types.ts';
import type { ITagDefinition, TTagPlacement, TTagSyntax } from '../doctree.types.ts';

/**
 * @summary The tags that a `tsdoc.json` file (and the files it extends) defines.
 * @public
 */
export interface ITsdocConfig {
  /** The tag definitions, in the order the files define them. */
  readonly definitions: readonly ITagDefinition[];
  /** `true` when a file sets `noStandardTags`: the registry then has no standard tags. */
  readonly noStandardTags: boolean;
  /** The problems in the files, one message each. */
  readonly problems: readonly string[];
}

/**
 * @summary Reads a file that an `extends` entry names.
 * @description
 * The function gets the entry as written and returns the parsed JSON of the file. It
 * throws when the file cannot be read.
 * @public
 */
export type TTsdocConfigLoader = (specifier: string) => unknown;

/**
 * @summary The syntax and placements that one TSDoc `syntaxKind` gives.
 */
export interface ITagShape {
  /** How the parser reads the content of the tag. */
  readonly syntax: TTagSyntax;
  /** Where the tag can stand. */
  readonly placements: readonly TTagPlacement[];
}

/**
 * @summary The options of {@linkcode createTagRegistry}.
 * @public
 */
export interface ICreateRegistryOptions {
  /** The tags of a `tsdoc.json` file, from {@linkcode readTsdocConfig}. */
  readonly tsdoc?: ITsdocConfig;
  /** The plugins whose `tag` hooks add definitions, in the order of the config. */
  readonly plugins?: readonly IPlugin[];
}
