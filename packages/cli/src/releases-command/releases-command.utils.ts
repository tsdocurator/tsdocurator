/**
 * @fileoverview
 * @summary The helpers of the command `releases`.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IReleaseStatus } from '../releases/releases.types.ts';
import { STATES } from './releases-command.const.ts';

/**
 * @summary Makes the text of the list: one line for each release, and the reasons under them.
 * @param {readonly IReleaseStatus[]} statuses The releases.
 * @returns {string} The text.
 */
export function listText(statuses: readonly IReleaseStatus[]): string {
  // Many releases have the same reason, so each reason is there one time, with a number.
  const reasons = [...new Set(statuses.flatMap(({ reason }) => reason ?? []))];
  const rows = statuses.map(({ release, state, reason }) => [
    release.version,
    release.date ?? '-',
    release.commit?.slice(0, 7) ?? '-',
    release.npm === undefined
      ? '-'
      : [...release.npm.tags, ...(release.npm.deprecated === undefined ? [] : ['deprecated'])].join(
          ', ',
        ) || 'yes',
    `${STATES[state]}${reason === undefined ? '' : ` [${reasons.indexOf(reason) + 1}]`}`,
  ]);
  const table = [['VERSION', 'DATE', 'COMMIT', 'NPM', 'DOCS'], ...rows];
  const widths = [0, 1, 2, 3].map((column) =>
    Math.max(...table.map((row) => (row[column] as string).length)),
  );
  return [
    ...table.map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    ),
    ...(reasons.length === 0 ? [] : ['']),
    ...reasons.map((reason, index) => `[${index + 1}] ${reason}`),
    '',
  ].join('\n');
}

/**
 * @summary Finds the releases to build.
 * @param {readonly IReleaseStatus[]} statuses The releases.
 * @param {readonly string[]} names The versions that the user named. None: the releases that the options choose.
 * @returns {{ readonly todo: readonly IReleaseStatus[], readonly unknown: readonly string[] }} The releases, and the names with no release.
 */
export function releasesToBuild(
  statuses: readonly IReleaseStatus[],
  names: readonly string[],
): {
  /** The releases to build. */
  readonly todo: readonly IReleaseStatus[];
  /** The names that no release has. */
  readonly unknown: readonly string[];
} {
  if (names.length === 0) {
    return { todo: statuses.filter(({ state }) => state === 'chosen'), unknown: [] };
  }
  const find = (name: string): IReleaseStatus | undefined =>
    statuses.find(({ release }) => release.version === name) ??
    statuses.find(({ release }) => `v${release.version}` === name);
  return {
    todo: [...new Set(names.flatMap((name) => find(name) ?? []))].filter(
      ({ state }) => state !== 'built',
    ),
    unknown: names.filter((name) => find(name) === undefined),
  };
}
