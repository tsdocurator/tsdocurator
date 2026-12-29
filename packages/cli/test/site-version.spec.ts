/**
 * @fileoverview
 * @summary Tests of the version of a site with no version on the command line and in the config.
 * The packages give it, and a private root does not (P-033).
 * @author MathAid
 */

import type { IProjectModel } from '@tsdocurator/core/model';
import { describe, expect, it } from 'vitest';

import { siteVersion } from '../src/site-version/index.ts';

/**
 * @summary Makes a project of the model with the fields that the function reads.
 * @param {string | undefined} version The version of the package.
 * @param {{ readonly name?: string, readonly private?: boolean, readonly status?: IProjectModel['status'] }} [more] The other fields.
 * @returns {IProjectModel} The project.
 */
function project(
  version: string | undefined,
  more: {
    /** The name of the package. */
    readonly name?: string;
    /** Whether the package is not published. */
    readonly private?: boolean;
    /** The status. Default: `documented`. */
    readonly status?: IProjectModel['status'];
  } = {},
): IProjectModel {
  return {
    info: {
      manifest: {
        ...(more.name === undefined ? {} : { name: more.name }),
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
    expect(siteVersion([project('0.1.0-rc.2'), project('0.1.0-rc.2')], { root: '0.0.2' })).toEqual({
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
        { root: '1.0.0' },
      ),
    ).toEqual({ version: '2.0.0' });
  });

  it('comes from private packages when no package is published', () => {
    const packages = [project('3.1.0', { private: true }), project('3.1.0', { private: true })];
    expect(siteVersion(packages, { root: '0.0.0' })).toEqual({ version: '3.1.0' });
  });

  it('is "current" for packages with more than one version, and the warning names them', () => {
    const { version, warning } = siteVersion([project('2.0.0'), project('1.2.0')], {
      root: '0.0.0',
    });
    expect(version).toBe('current');
    expect(warning).toContain('(1.2.0, 2.0.0)');
    expect(warning).toContain('--version-name');
  });

  it('is the version of the root only when no package has one', () => {
    expect(siteVersion([project(undefined)], { root: '1.4.0' })).toEqual({ version: '1.4.0' });
    expect(siteVersion([])).toEqual({ version: 'current' });
  });

  it('is the version of the package that the config names, also when the site does not document it', () => {
    const packages = [
      project('2.0.0', { name: '@x/ui' }),
      project('1.2.0', { name: '@x/server' }),
      project('5.0.0', { name: '@x/release', private: true, status: 'skipped' }),
    ];
    expect(siteVersion(packages, { package: '@x/server' })).toEqual({ version: '1.2.0' });
    expect(siteVersion(packages, { package: '@x/release' })).toEqual({ version: '5.0.0' });
  });

  it('does not guess when the workspace does not have the package of the config', () => {
    const packages = [project('2.0.0', { name: '@x/ui' }), project(undefined, { name: '@x/new' })];
    expect(() => siteVersion(packages, { package: '@x/iu' })).toThrow(/versionPackage.*"@x\/iu"/);
    expect(() => siteVersion(packages, { package: '@x/new' })).toThrow(RangeError);
  });
});
