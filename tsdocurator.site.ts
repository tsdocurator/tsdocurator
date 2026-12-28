/**
 * @fileoverview
 * @summary The config of the website of tsdocurator on Cloudflare: the usual config, and the sign-in for the internal documents.
 * @description
 * `pnpm self:docs` uses `tsdocurator.config.yaml`, for one reader on their own computer. This file is only
 * for the website. The clone of the private repository in `docs/internal/` gives the internal documents.
 *
 * ```text
 *   .docs/site             the public files. An internal document there only asks for a sign-in.
 *   .docs/site-protected   the internal documents, for the private Worker
 * ```
 *
 * The Workers are in `tools/docs-site`, and `.github/workflows/docs.yml` publishes them.
 * @author MathAid
 */

import { defineConfig, loadConfig } from './packages/cli/src/index.ts';

/** The usual config. */
const usual = await loadConfig(import.meta.dirname, 'tsdocurator.config.yaml');

export default defineConfig({
  ...usual.config,
  out: '.docs/site',
  // Cloudflare takes 20 000 files for free, and one version has about 1 600.
  releases: { limit: 8 },
  signIn: {
    protect: ['docs/internal/**'],
    handlers: 'tools/docs-site/sign-in.js',
    content: '/protected/',
  },
});
