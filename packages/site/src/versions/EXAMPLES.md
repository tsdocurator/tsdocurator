# Examples: the versions of a site

Each version has its own folder in the output folder, and a record in it.

## Find the newest release

<!-- example id="site/versions" runtime="none" -->

A prerelease is newer than the release before it, but `latest` does not go to it.

```ts file=main.ts
import { compareVersions, versionFolder, versionKind, versionList } from '@tsdocurator/site';

const versions = ['1.9.0', '2.0.0-beta.1', '1.10.0', 'canary'];
console.log([...versions].sort(compareVersions).join(' < '));
const list = versionList(
  versions.map((version) => ({
    folder: versionFolder(version),
    version,
    kind: versionKind(version),
    locales: ['en'],
    build: '',
  })),
);
console.log(list.aliases, list.versions.map(({ kind }) => kind).join());
```

```text output
canary < 1.9.0 < 1.10.0 < 2.0.0-beta.1
{ latest: '1.10.0' } prerelease,release,release,channel
```
