/**
 * @fileoverview
 * @summary The page that says how to serve the docs.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { layout, titleHtml } from '../layout/index.ts';
import type { ISiteContext } from '../site.types.ts';

/**
 * @summary Writes the guide page: how to start a local server, for all features (section 9.5).
 * @description The page works from disk too, because the limited-mode banner links to it.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 * @public
 */
export function guidePage(site: ISiteContext): string {
  const t = site.i18n.t;
  const run = (command: string): string =>
    t('guide.run', {}, { command: `<code>${command}</code>` });
  return layout(site, {
    path: site.plan.guide,
    title: site.i18n.text('guide.title'),
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      { label: site.i18n.text('guide.crumb') },
    ],
    main: `<article class="tdc-guide" id="guide">
${titleHtml(['info'], t('guide.title'), '', false)}
<p>${t('guide.intro')}</p>
<p>${t('guide.serve')}</p>
<ol class="tdc-list">
<li>${run('npx tsdocurator serve .')}</li>
<li>${t('guide.vite', {}, { command: '<code>npx vite .</code>' })}</li>
<li>${run('npx http-server .')}</li>
<li>${run('python -m http.server')}</li>
<li>${t('guide.vscode')}</li>
</ol>
<p>${t('guide.then', {}, { url: '<code>http://localhost:4173</code>' })}</p>
</article>`,
    toc: [],
  });
}
