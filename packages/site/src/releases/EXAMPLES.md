# Examples: the facts of the releases

The file `releases.json` in the output folder has what npm and GitHub say about each release.

## Write the list of the releases

<!-- example id="site/releases" runtime="none" -->

The newest release is first, by the rules of semantic versioning.

```ts file=main.ts
import { releasesJson, sortReleases, type IRelease } from '@tsdocurator/site';

const releases: IRelease[] = [
  { version: '1.9.0', kind: 'release', date: '2026-10-01' },
  { version: '1.10.0', kind: 'release', npm: { tags: ['latest'] } },
  { version: '2.0.0-beta.1', kind: 'prerelease' },
];
console.log(
  sortReleases(releases)
    .map(({ version }) => version)
    .join(' > '),
);
console.log(releasesJson(releases.slice(0, 1)).trim());
```

```text output
2.0.0-beta.1 > 1.10.0 > 1.9.0
{
  "format": 1,
  "releases": [
    {
      "version": "1.9.0",
      "kind": "release",
      "date": "2026-10-01"
    }
  ]
}
```
