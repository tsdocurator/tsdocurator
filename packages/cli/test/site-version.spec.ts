/**
 * @fileoverview
 * @summary Tests of the version of a site with no version on the command line and in the config: the packages decide, and a private root does not (P-033).
 * @author MathAid
 */

import type { IProjectModel } from '@altjsdoc/core/model';
import { describe, expect, it } from 'vitest';

import { siteVersion } from '../src/site-version.ts';

/**
 * @summary Makes a project of the model with the fields that the function reads.
 * @param {string | undefined} version The version of the package.
 * @param {{ readonly private?: boolean, readonly status?: IProjectModel['status'] }} [more] The other fields.
 * @returns {IProjectModel} The project.
 */
function project(
  version: string | undefined,
  more: {
    /** Whether the package is not published. */
    readonly private?: boolean;
    /** The status. Default: `documented`. */
    readonly status?: IProjectModel['status'];
  } = {},
): IProjectModel {
  return {
    info: {
      manifest: {
        ...(version === undefined ? {} : { version }),
        ...(more.private === undefined ? {} : { private: more.private }),
      },
    },
    status: more.status ?? 'documented',
  } as IProjectModel;
}

describe('the version of a site', () => {
  it('is the version that the packages share, and not the version of the private root', () => {
    // WebKrnl: the root has 0.0.2 on purpose.
    expect(siteVersion([project('0.1.0-rc.2'), project('0.1.0-rc.2')], '0.0.2')).toEqual({
      version: '0.1.0-rc.2',
    });
  });

  it('comes from the published packages that the site documents', () => {
    expect(
      siteVersion(
        [
          project('2.0.0'),
          project('0.0.0', { private: true }),
          project('9.0.0', { status: 'skipped' }),
          project('8.0.0', { status: 'failed' }),
          project(undefined),
        ],
        '1.0.0',
      ),
    ).toEqual({ version: '2.0.0' });
  });

  it('comes from private packages when no package is published', () => {
    const packages = [project('3.1.0', { private: true }), project('3.1.0', { private: true })];
    expect(siteVersion(packages, '0.0.0')).toEqual({ version: '3.1.0' });
  });

  it('is "current" for packages with more than one version, and the warning names them', () => {
    const { version, warning } = siteVersion([project('2.0.0'), project('1.2.0')], '0.0.0');
    expect(version).toBe('current');
    expect(warning).toContain('(1.2.0, 2.0.0)');
    expect(warning).toContain('--version-name');
  });

  it('is the version of the root only when no package has one', () => {
    expect(siteVersion([project(undefined)], '1.4.0')).toEqual({ version: '1.4.0' });
    expect(siteVersion([], undefined)).toEqual({ version: 'current' });
  });
});
