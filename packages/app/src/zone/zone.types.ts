/**
 * @fileoverview
 * @summary The types of the generated zone.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IVersionRecord } from '@tsdocurator/site';

/**
 * @summary The options of {@linkcode writeZone}.
 * @public
 */
export interface IZoneOptions {
  /** The folder of the project. */
  readonly app: string;
  /** The files to copy as they are: by output path, the absolute path of the source. */
  readonly copies: ReadonlyMap<string, string>;
  /** The versions that the project has already, from `readVersions`. Default: none. */
  readonly versions?: readonly IVersionRecord[];
  /** Replaces the generated files that the user changed. Default: `false`. */
  readonly isForced?: boolean;
}

/**
 * @summary The content of the manifest.
 */
export interface IManifest {
  /** The hashes that each file can have, by its name. */
  readonly files: Readonly<Record<string, readonly string[]>>;
}
