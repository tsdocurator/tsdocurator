# Examples: the past releases

`findReleases` collects the releases, and `releaseStatuses` says which ones get docs.

## Choose the releases that get docs

<!-- example id="cli/release-statuses" runtime="none" -->

The default is the newest patch of each minor version. A release that the site has already stays.

```ts file=main.ts
import { releaseStatuses, type IFoundRelease } from '@tsdocurator/cli';

const release = (version: string, more: Partial<IFoundRelease> = {}): IFoundRelease => ({
  version,
  kind: 'release',
  sources: ['git'],
  commit: 'a'.repeat(40),
  ...more,
});
const releases = [
  release('1.0.0'),
  release('1.0.1'),
  release('1.1.0'),
  release('2.0.0-rc.1', { kind: 'prerelease' }),
];
for (const status of releaseStatuses(releases, { range: '>=1.0.0' }, new Set(['1.0.0']))) {
  console.log(status.release.version, status.state, status.reason ?? '');
}
```

```text output
2.0.0-rc.1 left-out it is a prerelease
1.1.0 chosen
1.0.1 chosen
1.0.0 built
```
