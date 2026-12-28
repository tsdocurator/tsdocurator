/**
 * @fileoverview
 * @summary The helpers of the discovery of projects.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IPackageManifest, TJsonValue } from '@tsdocurator/core/model';

import { isRecord } from '../managers/index.ts';

/**
 * @summary Reads the parts of `package.json` that tsdocurator uses.
 * @param {unknown} value The parsed `package.json`.
 * @returns {IPackageManifest} The parts that have the right type.
 */
export function manifestOf(value: unknown): IPackageManifest {
  if (!isRecord(value)) {
    return {};
  }
  const text = (key: string): string | undefined =>
    typeof value[key] === 'string' ? (value[key] as string) : undefined;
  const name = text('name');
  const version = text('version');
  const description = text('description');
  const main = text('main');
  const module = text('module');
  const types = text('types') ?? text('typings');
  return {
    ...(name === undefined ? {} : { name }),
    ...(version === undefined ? {} : { version }),
    ...(description === undefined ? {} : { description }),
    ...(typeof value['private'] === 'boolean' ? { private: value['private'] } : {}),
    ...(value['exports'] === undefined ? {} : { exports: value['exports'] as TJsonValue }),
    ...(main === undefined ? {} : { main }),
    ...(module === undefined ? {} : { module }),
    ...(types === undefined ? {} : { types }),
    ...(value['bin'] === undefined ? {} : { bin: value['bin'] as TJsonValue }),
  };
}
