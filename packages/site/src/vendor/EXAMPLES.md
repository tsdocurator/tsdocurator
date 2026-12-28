# Examples: the copy of WebKrnl for the browser

The scripts of a page import some modules of WebKrnl. The site has its own copy of them, so it needs no CDN.

## List the modules that a site copies

<!-- example id="site/vendor" runtime="none" -->

A site with no playground and no sign-in does not have the modules of these parts.

```ts file=main.ts
import { VENDOR_FOLDER, vendorFiles, VENDORED_MODULES } from '@tsdocurator/site';

const files = vendorFiles();
for (const [name, path] of Object.entries(VENDORED_MODULES)) {
  console.log(files.has(`${VENDOR_FOLDER}/${path}`) ? 'yes' : 'no ', name);
}
```

```text output
yes @webkrnl/core
no  @webkrnl/security/auth
yes @webkrnl/security/consent
yes @webkrnl/state/settings
yes @webkrnl/branding/design-system
no  @webkrnl/transport/realtime
```
