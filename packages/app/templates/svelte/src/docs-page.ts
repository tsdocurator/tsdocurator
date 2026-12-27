import { createSubscriber } from 'svelte/reactivity';

import { docs, type IDocsPage } from './tsdocurator/generated/client.js';

const subscribe = createSubscriber((update) => docs.subscribe(update));

/** Returns the page that the reader sees. An effect or a template that calls it runs again for each new page. */
export function docsPage(): IDocsPage | null {
  subscribe();
  return docs.getPage();
}
