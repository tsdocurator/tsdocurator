/**
 * @fileoverview
 * @summary Finds the address of the website of tsdocurator in the settings of a job.
 * @description
 * The deploy, the messages and the release notes need the same address, so one function makes it.
 *
 * | Setting                | Gives                                                             |
 * | ---------------------- | ----------------------------------------------------------------- |
 * | `DOCS_URL`             | The address as it is, for a site with a domain. It comes first    |
 * | `CLOUDFLARE_SUBDOMAIN` | `https://tsdocurator.<subdomain>.workers.dev`                     |
 * @author MathAid
 */

/** The name of the public Worker, as in `tools/docs-site/wrangler.jsonc`. */
const WORKER = 'tsdocurator';

/** A subdomain, alone or in an address of `workers.dev`. */
const SUBDOMAIN =
  /^(?:(?:https:\/\/)?(?:[a-z0-9-]+\.)?([a-z0-9-]+)\.workers\.dev\/?|([a-z0-9-]+))$/i;

/**
 * @summary Returns the address of the website.
 * @param {Readonly<Record<string, string | undefined>>} env The settings.
 * @returns {string | undefined} The address, or `undefined` when no setting has a correct one.
 */
export function docsAddress(env: Readonly<Record<string, string | undefined>>): string | undefined {
  const url = (env['DOCS_URL'] ?? '').trim();
  if (url !== '') {
    return URL.canParse(url) ? url : undefined;
  }
  const [, inAddress, alone] = SUBDOMAIN.exec((env['CLOUDFLARE_SUBDOMAIN'] ?? '').trim()) ?? [];
  const subdomain = inAddress ?? alone;
  return subdomain === undefined
    ? undefined
    : `https://${WORKER}.${subdomain.toLowerCase()}.workers.dev`;
}
