import { defineConfig } from 'astro/config';

export default defineConfig({
  // The folder of the app on the domain, such as '/docs/'.
  base: '/',
  // Each page of the docs has a document, at the address that it has on the static site.
  build: { format: 'preserve' },
});
