# Examples: the sources of the releases

The past releases come from git, from npm and from GitHub.

## Name a package that is not on npm

<!-- example id="cli/npm-package" runtime="none" -->

Without `isPublic: false`, each registry would get the name of the package. No request goes out for this one.

```ts file=main.ts
import { findReleases, NPM_REGISTRY, type INpmPackage } from '@tsdocurator/cli';

const packages: INpmPackage[] = [
  { name: '@shop/internal', registry: NPM_REGISTRY, isPublic: false },
];
const { releases, failed } = await findReleases('/', { packages });
console.log(NPM_REGISTRY, releases.length, failed.size);
```

```text output
https://registry.npmjs.org 0 0
```
